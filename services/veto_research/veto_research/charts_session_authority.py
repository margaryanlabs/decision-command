"""Unwired Charts session verifier, requiring an independent session authority.

The HTTP client must verify TLS and must not retry or redirect. The session
lookup must evaluate revocation, expiry and configured session restrictions in
Charts, not merely assume an existing row is active. No refresh token is used.
"""
import base64
from dataclasses import dataclass
import json
import re
from uuid import UUID
from .commercial_api_gateway import SessionIdentity

ORIGIN = 'https://zomtqhwbkzvgbaxfzxvs.supabase.co'
JWT_PART = re.compile(r'[A-Za-z0-9_-]+')


@dataclass(frozen=True)
class SessionStatus:
    actor: UUID
    session: UUID
    active: bool
    valid_until_ms: int


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('DUPLICATE_CLAIM')
        result[key] = value
    return result


def uuid(value):
    if type(value) is not str:
        raise ValueError('INVALID_ID')
    result = UUID(value)
    if not result.int or str(result) != value:
        raise ValueError('INVALID_ID')
    return result


def verify_charts_session(*, env, authorization, client, read_session_status, clock_ms):
    """Validate the exact original bearer remotely, then check session status.

    Returns None on invalid identity; authority failures raise a generic error.
    No claim is trusted prior to successful Auth-server validation of the token.
    """
    if env.get('VETO_UHI_CHARTS_SESSION_ENABLED') != 'true':
        return None
    key = env.get('VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY')
    if env.get('VETO_CHARTS_SUPABASE_URL') not in (ORIGIN, ORIGIN+'/') or not isinstance(key,str) or not re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]{12,}',key):
        raise RuntimeError('AUTH_UNAVAILABLE')
    if type(authorization) is not str or not authorization.startswith('Bearer ') or len(authorization)>8192:
        return None
    token = authorization[7:]
    parts = token.split('.')
    if len(parts)!=3 or any(not JWT_PART.fullmatch(p) for p in parts):
        return None
    if not callable(read_session_status) or not callable(clock_ms):
        raise RuntimeError('AUTH_UNAVAILABLE')
    try:
        with client.stream('GET',ORIGIN+'/auth/v1/user',headers={
            'apikey':key,'Authorization':authorization,'Accept':'application/json',
            'Cache-Control':'no-store'},follow_redirects=False,timeout=6.0) as response:
            if response.status_code in (401,403):
                return None
            if response.status_code!=200 or response.headers.get('content-type','').split(';')[0].strip().lower()!='application/json':
                raise ValueError('AUTH_RESPONSE')
            raw=bytearray()
            for chunk in response.iter_bytes():
                raw.extend(chunk)
                if len(raw)>16384:
                    raise ValueError('AUTH_RESPONSE')
            user=json.loads(raw.decode('utf-8'),object_pairs_hook=unique)
    except Exception:
        raise RuntimeError('AUTH_UNAVAILABLE') from None
    try:
        claims=json.loads(base64.urlsafe_b64decode(parts[1]+'='*((-len(parts[1]))%4)).decode('utf-8'),object_pairs_hook=unique)
        if type(claims) is not dict or type(user) is not dict:
            return None
        actor, session = uuid(claims['sub']), uuid(claims['session_id'])
        if (uuid(user['id'])!=actor or claims.get('iss')!=ORIGIN+'/auth/v1'
                or claims.get('aud')!='authenticated' or claims.get('role')!='authenticated'
                or claims.get('is_anonymous') is not False or user.get('is_anonymous') is not False
                or not isinstance(user.get('email_confirmed_at'),str) or not user['email_confirmed_at']):
            return None
        exp, issued, now = claims['exp'], claims['iat'], clock_ms()
        if any(type(v) is not int for v in (exp,issued,now)) or not 0<issued*1000<=now<exp*1000<=253402300799000:
            return None
    except (ValueError,TypeError,KeyError,UnicodeError,RecursionError):
        return None
    try:
        status=read_session_status(actor,session)
        now=clock_ms()
        if (not isinstance(status,SessionStatus) or status.actor!=actor or status.session!=session
                or status.active is not True or type(status.valid_until_ms) is not int
                or type(now) is not int or not 0<now<min(status.valid_until_ms,exp*1000)<=253402300799000):
            return None
        return SessionIdentity(actor,session,min(status.valid_until_ms,exp*1000))
    except Exception:
        raise RuntimeError('AUTH_UNAVAILABLE') from None
