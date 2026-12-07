import asyncio
import unittest
from veto_research.commercial_http_host import read_ingress, IngressError

ORIGIN = "https://qa.example.com"
PATH = "/api/uhi/turn"
HEADERS = [(b"origin", ORIGIN.encode()), (b"authorization", b"Bearer a.b.c"), (b"content-type", b"application/json")]

class HostTests(unittest.IsolatedAsyncioTestCase):
    async def call(self, headers=None, messages=None, **changes):
        scope = dict(type="http", path=PATH, method="POST", query_string=b"", headers=HEADERS if headers is None else headers)
        scope.update(changes)
        it = iter(messages if messages is not None else [{"type":"http.request", "body":b"{}"}])
        async def receive():
            return next(it)
        return await read_ingress(scope, receive, expected_path=PATH, allowed_origin=ORIGIN)

    async def rejected(self, code, **kwargs):
        with self.assertRaises(IngressError) as exc:
            await self.call(**kwargs)
        self.assertEqual(exc.exception.status, code)

    async def test_valid_chunked(self):
        result = await self.call(messages=[{"type":"http.request","body":b"{","more_body":True},{"type":"http.request","body":b"}"}])
        self.assertEqual(result.raw,b"{}")
        self.assertEqual(result.authorization,"Bearer a.b.c")
        self.assertNotIn("Bearer", repr(result))
        self.assertNotIn("{}", repr(result))

    async def test_duplicate_headers(self):
        for name,value in HEADERS:
            await self.rejected(400,headers=HEADERS+[(name.upper(),value)])

    async def test_wrong_origin_auth_media(self):
        await self.rejected(403,headers=HEADERS[1:])
        await self.rejected(401,headers=[HEADERS[0],HEADERS[2]])
        await self.rejected(415,headers=HEADERS[:2])
        await self.rejected(415,headers=HEADERS+[(b"content-encoding",b"gzip")])

    async def test_prebuffer_limits(self):
        await self.rejected(413,headers=HEADERS+[(b"content-length",b"8193")])
        await self.rejected(413,messages=[{"type":"http.request","body":b"x"*8193}])
        await self.rejected(413,messages=[{"type":"http.request","body":b"", "more_body":True}]*128)

    async def test_framing(self):
        await self.rejected(400,headers=HEADERS+[(b"content-length",b"3")])
        await self.rejected(400,headers=HEADERS+[(b"content-length",b"2"),(b"transfer-encoding",b"chunked")])
        await self.rejected(400,messages=[{"type":"http.disconnect"}])
        await self.rejected(400,messages=[{"type":"http.request","body":b""}])

    async def test_route(self):
        await self.rejected(405,method="GET")
        await self.rejected(404,path="/wrong")
        await self.rejected(404,query_string=b"key=x")

    async def test_timeout(self):
        async def receive():
            await asyncio.sleep(1)
        with self.assertRaises(IngressError) as exc:
            await read_ingress(dict(type="http",path=PATH,method="POST",headers=HEADERS),receive,expected_path=PATH,allowed_origin=ORIGIN,timeout=.01)
        self.assertEqual(exc.exception.status,408)
