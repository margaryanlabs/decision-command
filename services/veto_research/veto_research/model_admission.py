"""ADV013C offline SQLite admission prototype; never grants provider execution."""
import hashlib
import hmac
import json
import re
import sqlite3
from contextlib import closing
from dataclasses import dataclass


def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def require(ok):
    if not ok:
        raise ValueError('admission rejected')


def integer(n, lo, hi):
    return type(n) is int and lo <= n <= hi


def strict_json(raw):
    require(type(raw) is bytes and 0 < len(raw) <= 16384)
    def pairs(items):
        out = {}
        for k, v in items:
            require(k not in out)
            out[k] = v
        return out
    def reject(_):
        raise ValueError('nonfinite number')
    try:
        value = json.loads(raw.decode('utf-8'), object_pairs_hook=pairs, parse_constant=reject, parse_float=reject)
    except (UnicodeError, RecursionError) as exc:
        raise ValueError('invalid JSON') from exc
    require(type(value) is dict)
    return value


@dataclass(frozen=True)
class Approval:
    body: bytes
    mac: str


class OfflineAdmission:
    """Private server-only object. Trusted caller supplies identity, clock and plan.

    SQLite file must be protected by OS permissions. No HTTP endpoint, session
    authentication, provider pricing, tokenization, transport or real billing.
    """
    def __init__(self, path, secret):
        require(type(secret) is bytes and len(secret) >= 32 and str(path) != ':memory:')
        self.path, self.secret = path, secret
        with closing(self.connect()) as db, db:
            db.executescript('''CREATE TABLE IF NOT EXISTS accounts(
                actor TEXT PRIMARY KEY, remaining INTEGER NOT NULL CHECK(remaining>=0));
                CREATE TABLE IF NOT EXISTS reservations(
                request_id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(actor),
                plan_hash TEXT NOT NULL, cap INTEGER NOT NULL CHECK(cap>0),
                state TEXT NOT NULL CHECK(state IN ('HELD','CAP_RETAINED')),
                UNIQUE(actor,plan_hash));
                CREATE TABLE IF NOT EXISTS reservation_bindings(
                request_id TEXT PRIMARY KEY REFERENCES reservations(request_id),
                payload BLOB NOT NULL, plan BLOB NOT NULL, nonce TEXT NOT NULL,
                approval_body BLOB NOT NULL, approval_mac TEXT NOT NULL);''')

    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.execute('PRAGMA foreign_keys=ON')
        return db

    def provision(self, actor, budget):
        require(isinstance(actor,str) and re.fullmatch(r'[A-Za-z0-9_-]{1,80}',actor) and integer(budget,0,10**12))
        with closing(self.connect()) as db, db:
            db.execute('INSERT INTO accounts VALUES (?,?)',(actor,budget))

    def sign(self, actor, binding, now_ms):
        """Internal signer only; uses ADV013B binding, not a user supplied envelope."""
        from .model_gateway_validation import unpack
        require(type(binding.payload) is bytes and type(binding.plan) is bytes and len(binding.payload)<=16384 and len(binding.plan)<=4096)
        p,e = unpack(binding)
        require(isinstance(actor,str) and re.fullmatch(r'[A-Za-z0-9_-]{1,80}',actor))
        require(integer(now_ms,p['as_of_ms'],e['expires_ms']-1) and integer(e['max_cost_microusd'],1,100000))
        body = canonical({'actor':actor,'request_id':binding.request_id,
            'plan_hash':hashlib.sha256(binding.plan).hexdigest(),'expires_ms':e['expires_ms'],
            'cap':e['max_cost_microusd'],'purpose':'OFFLINE_ONLY'})
        return Approval(body,hmac.new(self.secret,body,hashlib.sha256).hexdigest())

    def reserve(self, actor, binding, approval, now_ms, *, clock=None):
        expected = self.sign(actor,binding,now_ms)
        require(isinstance(approval,Approval) and type(approval.body) is bytes and type(approval.mac) is str and approval.body==expected.body and hmac.compare_digest(approval.mac,expected.mac))
        claim = strict_json(approval.body)
        with closing(self.connect()) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if clock is not None:
                require(integer(clock(),now_ms,claim['expires_ms']-1))
            cur = db.execute('UPDATE accounts SET remaining=remaining-? WHERE actor=? AND remaining>=?',(claim['cap'],actor,claim['cap']))
            require(cur.rowcount==1)
            try:
                db.execute('INSERT INTO reservations VALUES (?,?,?,?,?)',(claim['request_id'],actor,claim['plan_hash'],claim['cap'],'HELD'))
                db.execute('INSERT INTO reservation_bindings VALUES (?,?,?,?,?,?)',
                           (binding.request_id,binding.payload,binding.plan,binding.nonce,approval.body,approval.mac))
            except sqlite3.IntegrityError as exc:
                raise ValueError('duplicate reservation') from exc
        return {'request_id':claim['request_id'],'reserved_microusd':claim['cap'],'provider_execution_authorized':False}

    def _load_held(self, db, actor, request_id, now_ms):
        from .model_gateway_validation import Binding
        require(isinstance(request_id,str) and re.fullmatch(r'[a-f0-9]{64}',request_id))
        row=db.execute("SELECT b.payload,b.plan,b.nonce,b.approval_body,b.approval_mac,r.cap,r.plan_hash "
                       "FROM reservations r JOIN reservation_bindings b USING(request_id) "
                       "WHERE r.actor=? AND r.request_id=? AND r.state='HELD'",(actor,request_id)).fetchone()
        require(row is not None)
        payload,plan,nonce,body,mac,cap,plan_hash=row
        binding=Binding(request_id,payload,plan,nonce)
        expected=self.sign(actor,binding,now_ms)
        require(type(body) is bytes and type(mac) is str and body==expected.body and
                hmac.compare_digest(mac,expected.mac))
        claim=strict_json(body)
        require(claim['cap']==cap and claim['plan_hash']==plan_hash)
        return binding

    def load_held(self, actor, request_id, now_ms):
        """Read the actor-scoped authenticated snapshot; legacy rows fail closed."""
        with closing(self.connect()) as db:
            return self._load_held(db,actor,request_id,now_ms)

    def retain_cap(self, actor, request_id, *, clock=None):
        """No verified provider usage exists; no refund is permitted in this phase."""
        with closing(self.connect()) as db, db:
            db.execute('BEGIN IMMEDIATE')
            if clock is not None:
                self._load_held(db,actor,request_id,clock())
            cur=db.execute("UPDATE reservations SET state='CAP_RETAINED' WHERE actor=? AND request_id=? AND state='HELD'",(actor,request_id))
            require(cur.rowcount==1)

    def remaining(self, actor):
        with closing(self.connect()) as db:
            row=db.execute('SELECT remaining FROM accounts WHERE actor=?',(actor,)).fetchone()
            require(row is not None)
            return row[0]
