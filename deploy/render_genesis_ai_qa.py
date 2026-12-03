"""Fail-closed startup guard for the two existing Genesis QA services."""
import os
import sys
import re
import hashlib

def require(ok, code):
    if not ok:
        raise RuntimeError(code)

def main(role):
    import psycopg
    import boto3
    from botocore.config import Config
    from render_genesis_acceptance import runtime_dsn, GENESIS, API, RESEARCH, main as launch
    require(role in ("api","research"),"ROLE")
    require(not os.getenv("VETO_ACCEPT_DB_ADMIN"),"ADMIN_FORBIDDEN")
    require(os.getenv("VETO_ACCEPT_DB_HOST")=="dpg-dbvngenf3r2c73cqcpr0-a","QA_DB_HOST")
    require(re.fullmatch("[a-f0-9]{40}",os.getenv("RENDER_GIT_COMMIT","")),"REVISION")
    require(not os.getenv("VETO_RESEARCH_LOCAL_OBJECTS"),"LOCAL_STORAGE_FORBIDDEN")
    require(os.getenv("VETO_RESEARCH_S3_ENDPOINT")=="https://3a0f84d6c8787834800f7a84307bc2db.r2.cloudflarestorage.com","R2_ENDPOINT")
    require(os.getenv("VETO_RESEARCH_S3_BUCKET")=="veto-genesis-accept-afl3","R2_BUCKET")
    require(all(os.getenv(k) for k in ("AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY")),"R2_CREDENTIALS_MISSING")
    require(not os.getenv("AWS_SESSION_TOKEN"),"UNEXPECTED_SESSION_TOKEN")
    identity=API if role=="api" else RESEARCH
    with psycopg.connect(runtime_dsn(GENESIS,identity)) as conn:
        conn.execute("set transaction read only")
        row=conn.execute("""select current_database(),current_user,pg_has_role(current_user,%s,'USAGE'),
        rolsuper or rolcreatedb or rolcreaterole or rolbypassrls from pg_roles where rolname=current_user""",(identity[1],)).fetchone()
        require(row==(GENESIS,identity[0],True,False),"DB_ROLE")
        count=conn.execute("""select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='genesis' and c.relkind='r'""").fetchone()[0]
        require(count==13,"DB_SCHEMA")
    # Existing shared bucket, no new resources. Read-only list of the immutable
    # evidence prefix; do not list or print object names. Writer rights verified
    # separately by real observation publication, not assumed from list access.
    client=boto3.client("s3",endpoint_url=os.environ["VETO_RESEARCH_S3_ENDPOINT"],
       region_name="auto",config=Config(connect_timeout=5,read_timeout=10,retries={"max_attempts":1}))
    client.list_objects_v2(Bucket=os.environ["VETO_RESEARCH_S3_BUCKET"],Prefix="research/v1/",MaxKeys=1)
    require(len(os.getenv("VETO_RESEARCH_GATEWAY_TOKEN",""))>=32 if role=="api" else True,"GATEWAY_TOKEN_MISSING")
    # Limit activation to verified closed spot bars and operator dialogue.
    for k in ("VETO_GLOBAL_CONTEXT_SOURCE_APPROVED","VETO_SEC_SOURCE_APPROVED","VETO_GLOBAL_COUNCIL_ENABLED",
              "VETO_GLOBAL_COUNCIL_MEMORY_ENABLED","VETO_CONTEXTUAL_EXTERNAL_PLANNER_APPROVED",
              "VETO_SYNAPSE_EXTERNAL_AI_APPROVED","VETO_ACCEPT_GENESIS_SMOKE"):
        os.environ[k]="false"
    os.environ.update(VETO_ACCEPT_RESEARCH_PROBE_ONLY="false",VETO_CONTINUOUS_MARKET_ENABLED="true",
        VETO_MARKET_BRIEF_SOURCE_APPROVED="true",VETO_AI_OBSERVATORY_ENABLED="true",
        VETO_CONTEXTUAL_AGENT_ENABLED="true",VETO_AI_DIALOGUE_STORAGE_ENABLED="true")
    print("GENESIS_QA_PREFLIGHT_PASS",role,os.environ["RENDER_GIT_COMMIT"],flush=True)
    if role == "api":
        # Diagnostic only. The established startup guard above remains mandatory.
        # Never pass object-store, gateway or administrator credentials to the probe.
        from pathlib import Path
        from subprocess import run, TimeoutExpired, DEVNULL
        root=Path(__file__).resolve().parents[1]
        allowed=("PATH","HOME","VETO_ACCEPT_DB_HOST",
                 "VETO_ACCEPT_API_PASSWORD","RENDER_GIT_COMMIT")
        env={k:v for k,v in os.environ.items() if k in allowed}
        try:
            result=run([sys.executable,str(root/"docs/veto-ai/hosted_dialogue_rls_probe.py")],
                       env=env,timeout=15,check=False,stderr=DEVNULL)
            if result.returncode:
                print("GENESIS_DIALOGUE_RLS_PROBE_HOLD NONZERO",flush=True)
        except (TimeoutExpired,OSError):
            print("GENESIS_DIALOGUE_RLS_PROBE_HOLD UNAVAILABLE",flush=True)
    if role == "research":
        # Read-only validation of the already captured first two observations,
        # through the original restricted worker role. No privilege changes.
        from pathlib import Path
        from subprocess import Popen
        root=Path(__file__).resolve().parents[1]
        allowed=("PATH","HOME","AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY",
                 "AWS_DEFAULT_REGION","AWS_REGION","VETO_RESEARCH_S3_ENDPOINT",
                 "VETO_RESEARCH_S3_BUCKET","VETO_ACCEPT_DB_HOST",
                 "VETO_ACCEPT_RESEARCH_PASSWORD","RENDER_GIT_COMMIT")
        env={k:v for k,v in os.environ.items() if k in allowed}
        env["PYTHONPATH"]=str(root/"deploy")+os.pathsep+str(root/"services/veto_research")
        Popen([sys.executable,str(root/"docs/veto-ai/hosted_worker_sequence_gate.py")],env=env)
    launch(role)

if __name__=="__main__":
    try:
        main(sys.argv[1])
    except Exception as error:
        print("GENESIS_QA_HOLD",type(error).__name__,
              error.args[0] if isinstance(error,RuntimeError) and error.args and
              isinstance(error.args[0],str) and re.fullmatch("[A-Z0-9_]+",error.args[0]) else "",flush=True)
        sys.exit(1)
