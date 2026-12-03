import unittest
from contextlib import contextmanager
from hosted_dialogue_behavior_probe import probe


class Cursor:
    def __init__(self, rows=()): self.rows=list(rows)
    def fetchone(self): return self.rows[0] if self.rows else None
    def fetchall(self): return self.rows


class Denied(Exception):
    sqlstate='42501'


class Connection:
    autocommit=False
    def __init__(self, fault=None):
        self.fault=fault
        self.current=''
        self.owner=None
        self.state=None
        self.request=None
        self.rolled_back=False
        self.inserts=0
    @contextmanager
    def transaction(self):
        yield
    def rollback(self):
        self.rolled_back=True
        self.state=None
    def execute(self, query, args=()):
        q=' '.join(query.lower().split())
        if q.startswith('set '): return Cursor()
        if q.startswith('select current_database()'):
            return Cursor([('genesis','api',True,True,False,self.fault=='trigger',False)])
        if q.startswith('select a.attname'):
            return Cursor([(str(i),'','', 'nextval(\'unsafe\')' if self.fault=='default' else None) for i in range(12)])
        if q.startswith('select set_config'):
            self.current=args[0]; return Cursor()
        if q.startswith('insert into'):
            self.inserts+=1
            if self.current!=str(args[0]) and self.fault!='insert': raise Denied()
            self.owner=str(args[0]); self.request=args[2]; self.state='pending'; return Cursor([(args[2],)])
        visible=self.state is not None and (self.owner==self.current or self.fault=='read')
        if q.startswith('select state'): return Cursor([(self.state,)] if visible else [])
        if q.startswith('update '):
            if (visible or self.fault=='update') and (self.state=='pending' or self.fault=='terminal'):
                self.state='failed'; return Cursor([(self.request,)])
            return Cursor()
        if q.startswith('delete '):
            if visible or self.fault=='delete':
                self.state=None; return Cursor([(self.request,)])
            return Cursor()
        raise AssertionError(q)


class ProbeTests(unittest.TestCase):
    def test_success_and_rollback(self):
        c=Connection(); r=probe(c,'genesis','api')
        self.assertEqual(r['result'],'PASS')
        self.assertEqual(r['real_account_acceptance'],'NOT_RUN')
        self.assertEqual(r['commercial_release'],'HOLD')
        self.assertTrue(c.rolled_back)
        self.assertIsNone(c.state)
    def test_cross_actor_failures_roll_back(self):
        for fault,code in [('read','CROSS_ACTOR_READ'),('update','CROSS_ACTOR_UPDATE'),
                           ('delete','CROSS_ACTOR_DELETE'),('insert','CROSS_ACTOR_INSERT_ALLOWED'),
                           ('terminal','COMPLETED_TURN_UPDATE')]:
            c=Connection(fault)
            with self.subTest(fault=fault), self.assertRaisesRegex(RuntimeError,code): probe(c,'genesis','api')
            self.assertTrue(c.rolled_back)
    def test_guards_precede_inserts(self):
        for fault,code in [('trigger','BEHAVIOR_SCHEMA_GUARD'),('default','BEHAVIOR_DEFAULT_GUARD')]:
            c=Connection(fault)
            with self.subTest(fault=fault), self.assertRaisesRegex(RuntimeError,code): probe(c,'genesis','api')
            self.assertEqual(c.inserts,0)
            self.assertTrue(c.rolled_back)
    def test_autocommit_refused(self):
        c=Connection(); c.autocommit=True
        with self.assertRaisesRegex(RuntimeError,'AUTOCOMMIT_FORBIDDEN'): probe(c,'genesis','api')
        self.assertEqual(c.inserts,0)

if __name__=='__main__': unittest.main()
