"""Run the existing authenticated QA gate against this API instance only."""
import os
import json
import time
import uuid
import re
import httpx
import runtime_gate

def main():
    port = int(os.getenv("PORT", "10000"))
    if not 1 <= port <= 65535:
        raise ValueError("PORT")
    expected = os.environ["VETO_AI_RUNTIME_QA_REVISION"]
    token = os.environ["VETO_RESEARCH_GATEWAY_TOKEN"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{48,256}", token):
        raise ValueError("INVALID_GATEWAY_TOKEN")
    actor = str(uuid.uuid4())
    origin = f"http://127.0.0.1:{port}"
    deadline = time.monotonic() + 90
    with httpx.Client(timeout=12, follow_redirects=False, trust_env=False) as client:
        while True:
            try:
                response = client.get(origin + "/health", timeout=2)
                if response.status_code == 200 and response.json().get("status") == "ok":
                    break
            except (httpx.HTTPError, ValueError):
                pass
            if time.monotonic() >= deadline:
                raise ValueError("LOCAL_HEALTH_TIMEOUT")
            time.sleep(2)
        def request(method, path, body, auth):
            headers = {"Accept":"application/json"}
            if auth:
                headers.update({"Authorization":"Bearer "+token,"X-Veto-Actor":actor})
            with client.stream(method, origin+path, headers=headers, json=body) as res:
                if res.status_code != 200:
                    return res.status_code, {}
                data = bytearray()
                for chunk in res.iter_bytes():
                    if len(data)+len(chunk)>512*1024:
                        raise ValueError("OVERSIZED_REPLY")
                    data.extend(chunk)
                obj = json.loads(data)
                if not isinstance(obj,dict):
                    raise ValueError("INVALID_REPLY")
                return res.status_code,obj
        result = runtime_gate.run(request, expected)
        print("VETO_AI_HOSTED_GATE",json.dumps(result,sort_keys=True),flush=True)
        import hosted_dialogue_gate
        def dialogue_request(method,path,body,identity):
            headers={"Accept":"application/json"}
            if identity is not None:
                headers.update({"Authorization":"Bearer "+token,"X-Veto-Actor":identity})
            with client.stream(method,origin+path,headers=headers,json=body) as res:
                if res.status_code != 200:
                    return res.status_code,{}
                data=bytearray()
                for chunk in res.iter_bytes():
                    if len(data)+len(chunk)>2*1024*1024:
                        raise ValueError("DIALOGUE_OVERSIZED_REPLY")
                    data.extend(chunk)
                obj=json.loads(data)
                if not isinstance(obj,dict):
                    raise ValueError("DIALOGUE_INVALID_REPLY")
                return res.status_code,obj
        result=hosted_dialogue_gate.run(dialogue_request)
        print("VETO_AI_HOSTED_DIALOGUE_GATE",json.dumps(result,sort_keys=True),flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        code = error.args[0] if isinstance(error,ValueError) and error.args and isinstance(error.args[0],str) and re.fullmatch("[A-Z0-9_]+",error.args[0]) else type(error).__name__
        print("VETO_AI_HOSTED_GATE_HOLD",code,flush=True)
