import json
from pathlib import Path
import sys
import os
import tempfile
import unittest
from unittest.mock import patch
from io import BytesIO
import importlib.util
spec = importlib.util.spec_from_file_location("founder_connect", Path(__file__).with_name("connect.py"))
connect = importlib.util.module_from_spec(spec)
spec.loader.exec_module(connect)


class Provision(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        directory = Path(folder.name)
        (directory/".env").write_text("VETO_QUANT_INTERNAL_TOKEN=" + "x"*40)
        (directory/".env").chmod(0o600)
        original_stat = Path.stat
        def owned(path,*args,**kwargs):
            info = original_stat(path,*args,**kwargs)
            fields=list(info)
            if path in (directory, directory/".env", directory/"tunnel.token"):
                fields[4]=0
            return os.stat_result(fields)
        for obj, name, value in [(Path,"stat",owned),(connect,"ROOT",directory),(connect,"STORE",directory),
                                 (connect.os,"geteuid",lambda:0),(connect.getpass,"getpass",lambda prompt:"t"*36),
                                 (connect.urllib.request,"build_opener",lambda *a:self),
                                 (sys.stdin,"isatty",lambda:True),(connect.os,"umask",lambda mode:0)]:
            p = patch.object(obj,name,value)
            p.start()
            self.addCleanup(p.stop)
        self.ready=True
        self.preview=False
        self.has_secret=False
        self.write_count=0

    def open(self,request,timeout):
        if request.full_url=="http://127.0.0.1:18080/v3/health":
            self.assertEqual(request.headers["Authorization"],"Bearer "+"x"*40)
            return BytesIO(json.dumps({"execution_authorized":False,"data":{"ready":self.ready}}).encode())
        self.assertTrue(request.full_url.startswith("https://api.cloudflare.com/client/v4/accounts/"+connect.ACCOUNT+"/"))
        self.assertEqual(request.headers["Authorization"],"Bearer "+"t"*36)
        path=request.full_url.split("/")[-1]
        if path=="settings":
            bindings=[{"name":"FOUNDER_HOST","text":"app.vetointelligence.com"},
                      {"name":"EXECUTION_AUTHORIZED","text":"false"},
                      {"name":"DATA_LICENSE_MODE","text":"INTERNAL"}]
            names=["QUANT_ACCESS_ID","QUANT_ACCESS_SECRET"]
            if self.has_secret:
                names.append(connect.NAME)
            result={"bindings":bindings+[{"name":k,"type":"secret_text"} for k in names]}
        elif path=="subdomain":
            result={"enabled":self.preview,"previews_enabled":self.preview}
        elif path==connect.TUNNEL:
            result={"name":"veto-quant-v3","id":connect.TUNNEL,"status":"inactive"}
        elif path=="configurations":
            result={"config":{"ingress":[{"hostname":"quant.vetointelligence.com","service":"http://127.0.0.1:18080",
                      "originRequest":{"access":{"required":True}}},{"service":"http_status:404"}]}}
        elif path=="token":
            result="y"*80
        elif path=="secrets":
            self.assertEqual(request.method,"PUT")
            self.assertEqual(json.loads(request.data),{"name":connect.NAME,"type":"secret_text","text":"x"*40})
            self.write_count+=1
            result={"name":connect.NAME}
        else:
            self.fail()
        return BytesIO(json.dumps({"result":result,"success":True}).encode())

    def test_idempotent(self):
        connect.main()
        self.assertEqual((connect.STORE/"tunnel.token").stat().st_mode & 0o777,0o600)
        self.has_secret=True
        connect.main()
        self.assertEqual(self.write_count,1)

    def test_unhealthy(self):
        self.ready=False
        with self.assertRaises(ValueError):
            connect.main()
        self.assertEqual(self.write_count,0)

    def test_public_preview(self):
        self.preview=True
        with self.assertRaises(ValueError):
            connect.main()
        self.assertEqual(self.write_count,0)
