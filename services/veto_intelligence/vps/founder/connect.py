"""One-time local handoff on the VETO VPS. No keys in argv, source, shell history or output."""
import getpass
import json
import os
import re
import stat
import sys
import tempfile
import urllib.request
import warnings
from pathlib import Path

ACCOUNT = "4e8533a43255fbd48124f24ae5441ca2"
TUNNEL = "e2fcc543-f60c-4b15-8f7b-f711f33ce9e5"
WORKER = "veto-signature-founder"
ROOT = Path("/opt/margaryan/veto/services/veto_intelligence/vps")
STORE = Path("/etc/veto-quant-v3")
NAME = "VETO_QUANT_INTERNAL_TOKEN"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def require(condition):
    if not condition:
        raise ValueError("precondition")


def main():
    global step
    step = "local lock and API health"
    os.umask(0o077)
    require(os.geteuid() == 0 and sys.stdin.isatty())
    warnings.simplefilter("error", getpass.GetPassWarning)
    env = ROOT / ".env"
    for path, mode in ((env, 0o600), (STORE, 0o700)):
        require(not path.is_symlink() and path.stat().st_uid == 0 and stat.S_IMODE(path.stat().st_mode) == mode)
    tokens = [row.split("=", 1)[1].strip().strip("'\"") for row in env.read_text().splitlines()
              if row.startswith(NAME + "=")]
    require(len(tokens) == 1 and re.fullmatch(r"[!-~]{32,512}",tokens[0]))
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    request = urllib.request.Request("http://127.0.0.1:18080/v3/health",
                                     headers={"Authorization": "Bearer " + tokens[0]})
    with opener.open(request, timeout=8) as res:
        packet = json.load(res)
    require(packet["data"]["ready"] is True and packet["execution_authorized"] is False)
    step = "short-lived Cloudflare credential"
    admin = getpass.getpass("Temporary VETO Cloudflare API token (hidden): ").strip()
    require(20 <= len(admin) <= 512 and admin != tokens[0])

    def api(path, body=None):
        url = "https://api.cloudflare.com/client/v4/accounts/" + ACCOUNT + path
        req = urllib.request.Request(url, method="GET" if body is None else "PUT",
            headers={"Authorization":"Bearer " + admin,"Content-Type":"application/json"},
            data=None if body is None else json.dumps(body).encode())
        with opener.open(req, timeout=20) as response:
            doc = json.load(response)
        require(doc["success"] is True)
        return doc["result"]

    step = "worker bindings"
    url = "/workers/scripts/" + WORKER
    settings = api(url + "/settings")
    bindings = {v["name"]: v for v in settings["bindings"]}
    require(bindings["FOUNDER_HOST"]["text"] == "app.vetointelligence.com")
    require(bindings["EXECUTION_AUTHORIZED"]["text"] == "false")
    require(bindings["DATA_LICENSE_MODE"]["text"] == "INTERNAL")
    require(all(bindings[k]["type"] == "secret_text" for k in ("QUANT_ACCESS_ID","QUANT_ACCESS_SECRET")))
    urls = api(url + "/subdomain")
    require(urls["enabled"] is False and urls["previews_enabled"] is False)
    step = "tunnel check"
    tunnel = api("/cfd_tunnel/" + TUNNEL)
    require(tunnel["id"] == TUNNEL and tunnel["name"] == "veto-quant-v3")
    conf = api("/cfd_tunnel/" + TUNNEL + "/configurations")["config"]["ingress"]
    require(len(conf)==2 and conf[-1]["service"]=="http_status:404")
    require(conf[0]["hostname"]=="quant.vetointelligence.com" and conf[0]["service"]=="http://127.0.0.1:18080")
    require(conf[0]["originRequest"]["access"]["required"] is True)
    step = "connector credential"
    connector = api("/cfd_tunnel/" + TUNNEL + "/token")
    require(isinstance(connector, str) and len(connector)>64 and connector.isascii())
    dest = STORE / "tunnel.token"
    if dest.exists():
        require(not dest.is_symlink() and dest.stat().st_uid == 0 and
                stat.S_IMODE(dest.stat().st_mode) == 0o600 and dest.read_text().strip() == connector)
    else:
        require(tunnel["status"] in ("inactive", "down"))
        with tempfile.NamedTemporaryFile(mode="w",dir=STORE,delete=False) as tmp:
            tmp.write(connector)
        try:
            os.link(tmp.name,dest)
        finally:
            os.unlink(tmp.name)
    step = "origin authentication"
    if NAME not in bindings:
        saved = api(url + "/secrets", {"name":NAME, "type":"secret_text", "text":tokens[0]})
        require(saved["name"]==NAME)
    else:
        require(bindings[NAME]["type"]=="secret_text")
        print("Existing origin secret preserved. Verify origin response separately.")
    print("VETO connector and Worker credentials staged. Revoke the temporary Cloudflare API token.")


if __name__ == "__main__":
    step = "start"
    try:
        main()
    except Exception as error:
        print("STOP",step,type(error).__name__,getattr(error,"code",""),file=sys.stderr)
        sys.exit(1)
