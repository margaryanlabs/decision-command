"""Run UHI staged SQL QA on a NEW local Unix-socket-only PostgreSQL cluster.

No DSN argument, no remote server, no persistent database, no paid inference.
The auth/billing fixture is synthetic: passing is not real Supabase acceptance.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[3]
SQL = ROOT / "docs/veto-ai/sql"
STAGES = (
    ("UHI_004A_WALLET_PROPOSED.sql", "UHI_004A_WALLET_QA.sql"),
    ("UHI_004B_BUDGET_PROPOSED.sql", "UHI_004B_BUDGET_QA.sql"),
    ("UHI_005B_DISPATCH_PROPOSED.sql", "UHI_005B_DISPATCH_QA.sql"),
    ("UHI_009F_RESPONSE_PROPOSED.sql", "UHI_009F_RESPONSE_QA.sql"),
    ("UHI_009H_RECOVERY_PROPOSED.sql", "UHI_009H_RECOVERY_QA.sql"),
    ("UHI_009I3_EXPORT_PERMISSION_PROPOSED.sql", "UHI_009I3_EXPORT_PERMISSION_QA.sql"),
    ("UHI_009I4_STORAGE_PERMISSION_PROPOSED.sql", "UHI_009I4_STORAGE_PERMISSION_QA.sql"),
    ("UHI_009I7_PAID_LIFECYCLE_PROPOSED.sql", "UHI_009I7_PAID_LIFECYCLE_QA.sql"),
    ("UHI_009I8_BILLING_BRIDGE_PROPOSED.sql", "UHI_009I8_BILLING_BRIDGE_QA.sql"),
    ("UHI_009I12_CREDIT_ELIGIBILITY_PROPOSED.sql", "UHI_009I12_CREDIT_ELIGIBILITY_QA.sql"),
    ("UHI_009I13_CUSTOMER_SUBSIDY_PROPOSED.sql", "UHI_009I13_CUSTOMER_SUBSIDY_QA.sql"),
    ("UHI_009I18_REQUEST_ADMISSION_PROPOSED.sql", "UHI_009I18_REQUEST_ADMISSION_QA.sql"),
    ("UHI_009I28_MERCHANT_BINDING_PROPOSED.sql", "UHI_009I28_MERCHANT_BINDING_QA.sql"),
    ("UHI_009I29_PACK_SETTLEMENT_PROPOSED.sql", "UHI_009I29_PACK_SETTLEMENT_QA.sql"),
    ("UHI_009I31_PACK_CONSUMPTION_PROPOSED.sql", "UHI_009I31_PACK_CONSUMPTION_QA.sql"),
    ("UHI_009I32_MODE_ADMISSION_PROPOSED.sql", "UHI_009I32_MODE_ADMISSION_QA.sql"),
)


CLUSTER_PROBE = """select json_build_object(
    'data_directory', current_setting('data_directory'),
    'socket_dir', current_setting('unix_socket_directories'),
    'listen_addresses', current_setting('listen_addresses'),
    'role', current_user, 'database', current_database(),
    'unix_socket', inet_server_addr() is null, 'port', current_setting('port'))"""


def verify_local_cluster(psql, *, data, sock, port, env):
    """Fail before staged writes unless the new cluster identifies itself exactly."""
    result = subprocess.run([str(x) for x in [psql, "-X", "-w", "-qAt", "-v",
        "ON_ERROR_STOP=1", "-h", sock, "-p", port, "-U", "uhi_qa_owner",
        "-d", "postgres", "-c", CLUSTER_PROBE]], env=env, check=True,
        timeout=30, capture_output=True, text=True)
    expected = {"data_directory": str(data), "socket_dir": str(sock),
                "listen_addresses": "", "role": "uhi_qa_owner",
                "database": "postgres", "unix_socket": True, "port": str(port)}
    try:
        actual = json.loads(result.stdout)
    except (ValueError, TypeError):
        raise RuntimeError("ISOLATED_CLUSTER_IDENTITY_MISMATCH") from None
    if (type(actual) is not dict or actual != expected
            or actual.get("unix_socket") is not True):
        raise RuntimeError("ISOLATED_CLUSTER_IDENTITY_MISMATCH")


def snapshot_sql(expected_sha, names, destination, *, root=ROOT):
    """Materialize exact committed SQL, ignoring mutable working-tree files."""
    def git(*args):
        return subprocess.check_output(["git", "-C", str(root), *args], timeout=15)
    if (not isinstance(expected_sha, str) or not re.fullmatch(r"[0-9a-f]{40}", expected_sha)
            or git("rev-parse", "HEAD").decode().strip() != expected_sha):
        raise RuntimeError("SQL_CHECKOUT_SHA_MISMATCH")
    paths = []
    for name in names:
        if not isinstance(name, str) or not re.fullmatch(r"UHI_[A-Z0-9_]+\.sql", name):
            raise RuntimeError("INVALID_SQL_FIXTURE_NAME")
        ref = expected_sha + ":docs/veto-ai/sql/" + name
        blob = git("rev-parse", ref).decode().strip()
        raw = git("cat-file", "blob", ref)
        computed = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
        if blob != computed:
            raise RuntimeError("SQL_GIT_BLOB_MISMATCH")
        path = destination / name
        path.write_bytes(raw)
        paths.append(path)
        print("SQL_BLOB", blob, name, flush=True)
    return paths


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pg-bin", type=Path, help="Directory containing local initdb, pg_ctl, psql")
    parser.add_argument("--expected-sha", help="Require exact HEAD and execute committed SQL blobs only")
    args = parser.parse_args()
    if os.name != "posix" or os.geteuid() == 0:
        parser.error("Run as an unprivileged local Unix user")
    tools = {}
    for name in ("initdb", "pg_ctl", "psql", "postgres"):
        path = str(args.pg_bin.resolve() / name) if args.pg_bin else shutil.which(name)
        if not path or not os.access(path, os.X_OK):
            parser.error("Local PostgreSQL binary missing: " + name)
        tools[name] = str(Path(path).resolve())
    names = ["UHI_LOCAL_QA_FIXTURE.sql", *(name for pair in STAGES for name in pair)]
    files = [SQL / name for name in names]
    if args.expected_sha is None:
        for path in files:
            if not path.is_file():
                parser.error("Missing staged fixture: " + path.name)
        print("UNPINNED SQL QA: local development only", flush=True)
    # Strip inherited PG variables (including service, password, host, database,
    # options and SSL). Explicit local socket and role in every psql invocation.
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
    def run(argv):
        subprocess.run([str(x) for x in argv], env=env, check=True, timeout=120)
    with tempfile.TemporaryDirectory(prefix="uhiqa-", dir="/tmp") as tmp:
        root = Path(tmp)
        if args.expected_sha is not None:
            snapshot = root / "sql"
            snapshot.mkdir(mode=0o700)
            files = snapshot_sql(args.expected_sha, names, snapshot)
        data, sock = root / "db", root / "sock"
        sock.mkdir(mode=0o700)
        port = "55439"
        run([tools["initdb"], "-D", data, "-U", "uhi_qa_owner",
             "--auth-local=trust", "--auth-host=reject", "--no-locale", "--encoding=UTF8"])
        started = False
        try:
            # Disable TCP entirely. The private socket directory is created by
            # this process and cannot point at any pre-existing database.
            opts = "-c listen_addresses='' -k " + str(sock) + " -p " + port
            run([tools["pg_ctl"], "-D", data, "-l", root / "postgres.log", "-o", opts, "-w", "start"])
            started = True
            verify_local_cluster(tools["psql"], data=data, sock=sock, port=port, env=env)
            print("Verified new local Unix-socket cluster identity", flush=True)
            for path in files:
                print("QA:", path.name, flush=True)
                run([tools["psql"], "-X", "-w", "-v", "ON_ERROR_STOP=1", "-h", sock,
                     "-p", port, "-U", "uhi_qa_owner", "-d", "postgres", "-f", path])
            print("STAGED SYNTHETIC SQL QA PASSED (not production acceptance)")
            if args.expected_sha is not None:
                print("SQL_QA_SHA=" + args.expected_sha, flush=True)
        finally:
            # pg_ctl may have started the process even if its wait failed.
            if started or (data / "postmaster.pid").exists():
                run([tools["pg_ctl"], "-D", data, "-m", "immediate", "-w", "stop"])


if __name__ == "__main__":
    main()
