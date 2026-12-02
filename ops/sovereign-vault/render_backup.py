#!/usr/bin/env python3
"""Owner-operated, fail-closed Render logical-export backup. No DB connections."""
import argparse
import datetime as dt
import fcntl
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.parse
import urllib.request

DATABASES = {
    "helix-production": "dpg-dc1anhff3r2c73c627hg-a",
    "genesis-research": "dpg-dbvngenf3r2c73cqcpr0-a",
    "helix-acceptance": "dpg-dbvngenf3r2c73cqcps0-a",
}
API = "https://api.render.com/v1"
MAX_DOWNLOAD = 256 * 1024**2
MAX_EXPANDED = 2 * 1024**3

class BackupError(Exception):
    pass

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise BackupError("Unexpected API redirect")

def safe_https(url):
    p = urllib.parse.urlsplit(url)
    if p.scheme != "https" or not p.hostname or p.username or p.password:
        raise BackupError("Download URL must use HTTPS without userinfo")
    return url

class HTTPSRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, safe_https(newurl))

def api_exports(db, token, create=False):
    req = urllib.request.Request(
        API + "/postgres/" + db + "/export",
        headers={"Authorization": "Bearer " + token, "Accept": "application/json"},
        method="POST" if create else "GET",
    )
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as res:
        if create:
            if res.status != 202:
                raise BackupError("Unexpected export creation status")
            return None
        result = json.loads(res.read(2 * 1024**2))
        if not isinstance(result, list):
            raise BackupError("Unexpected export listing")
        for entry in result:
            if not isinstance(entry, dict) or not isinstance(entry.get("id"), str) or not isinstance(entry.get("createdAt"), str):
                raise BackupError("Malformed export metadata")
        return result

def timestamp(value):
    parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise BackupError("Export timestamp lacks timezone")
    return parsed

def select_export(entries, cutoff):
    fresh = [x for x in entries if timestamp(x["createdAt"]) >= cutoff]
    if not fresh:
        return None
    return max(fresh, key=lambda x: timestamp(x["createdAt"]))

def obtain_export(db, token, fresh_hours, wait_seconds):
    cutoff = dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=fresh_hours)
    entries = api_exports(db, token)
    entry = select_export(entries, cutoff)
    if entry is None:
        before = {x["id"] for x in entries}
        api_exports(db, token, create=True)
    else:
        before = set()
    deadline = time.monotonic() + wait_seconds
    while True:
        entries = api_exports(db, token)
        entry = select_export([x for x in entries if x["id"] not in before], cutoff)
        if entry is not None and isinstance(entry.get("url"), str) and entry["url"]:
            return entry
        if time.monotonic() >= deadline:
            raise BackupError("Fresh export not ready; no old-export fallback")
        time.sleep(10)

def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024**2), b""):
            digest.update(chunk)
    return digest.hexdigest()

def download(url, path, max_bytes):
    total = 0
    deadline = time.monotonic() + 600
    # No Render bearer token on the signed download request or its redirects.
    with urllib.request.build_opener(HTTPSRedirect()).open(safe_https(url), timeout=30) as source, path.open("xb") as out:
        if source.status != 200:
            raise BackupError("Unexpected download status")
        for chunk in iter(lambda: source.read(1024**2), b""):
            total += len(chunk)
            if total > max_bytes or time.monotonic() > deadline:
                raise BackupError("Download exceeds configured bound")
            out.write(chunk)
    if not total:
        raise BackupError("Empty download")
    return total

def inspect_archive(path):
    count, expanded, toc, data_members = 0, 0, 0, 0
    seen = set()
    with gzip.open(path, "rb") as stream:
        with tarfile.open(fileobj=stream, mode="r|") as archive:
            for member in archive:
                count += 1
                if count > 100000:
                    raise BackupError("Archive member count exceeds bound")
                name = member.name
                parts = Path(name).parts
                if not parts or name.startswith("/") or ".." in parts or "\\" in name:
                    raise BackupError("Unsafe archive path")
                if member.isdir():
                    continue
                if not member.isfile() or member.name in seen:
                    raise BackupError("Unsupported or repeated archive member")
                seen.add(member.name)
                expanded += member.size
                if expanded > MAX_EXPANDED:
                    raise BackupError("Expanded archive exceeds bound")
                body = archive.extractfile(member)
                if body is None:
                    raise BackupError("Unreadable member")
                with body:
                    if parts[-1] == "toc.dat":
                        toc += 1
                        if body.read(5) != b"PGDMP":
                            raise BackupError("Invalid PostgreSQL TOC signature")
                    elif re.fullmatch(r"\d+\.dat(?:\.(?:gz|lz4|zst))?", parts[-1]):
                        data_members += 1
                    while body.read(1024**2):
                        pass
        # Consume remaining gzip stream, including its checksum/trailer.
        trailing = 0
        for chunk in iter(lambda: stream.read(1024**2), b""):
            trailing += len(chunk)
            if trailing > 1024**2:
                raise BackupError("Unexpected trailing archive data")
    if toc != 1:
        raise BackupError("Exactly one PostgreSQL TOC required")
    return {"members": count, "expanded_bytes": expanded, "table_data_members": data_members,
            "verification": "ARCHIVE_STRUCTURE_ONLY", "restore_test": "NOT_RUN"}

def encrypt(source, target, recipient):
    result = subprocess.run(
        ["age", "-r", recipient, "-o", str(target), str(source)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600,
        check=False,
    )
    if result.returncode != 0 or not target.is_file() or not target.stat().st_size:
        raise BackupError("Encryption failed")

def save_receipt(path, receipt):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as out:
        temp = Path(out.name)
        json.dump(receipt, out, indent=2, sort_keys=True)
        out.write("\n")
        out.flush()
        os.fsync(out.fileno())
    try:
        os.link(temp, path)
    finally:
        temp.unlink(missing_ok=True)

def remote_verify(local, remote):
    target = remote.rstrip("/") + "/" + local.name
    result = subprocess.run(["rclone", "copyto", "--immutable", "--retries", "2",
                             str(local), target], stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL, timeout=600, check=False)
    if result.returncode:
        raise BackupError("Encrypted remote upload failed")
    with tempfile.TemporaryDirectory(dir=local.parent) as tmp:
        check = Path(tmp) / "remote.age"
        result = subprocess.run(["rclone", "copyto", "--retries", "2", target, str(check)],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                timeout=600, check=False)
        if result.returncode or not check.is_file() or sha256(check) != sha256(local):
            raise BackupError("Remote ciphertext verification failed")

def backup_one(label, db, args, token, recipient):
    entry = obtain_export(db, token, args.fresh_hours, args.wait_seconds)
    export_id = entry["id"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", export_id):
        raise BackupError("Unexpected export identifier")
    stamp = timestamp(entry["createdAt"]).strftime("%Y%m%dT%H%M%SZ")
    prefix = label + "-" + stamp + "-" + export_id
    destination = args.output / (prefix + ".dir.tar.gz.age")
    receipt_path = args.output / (prefix + ".receipt.json")
    if destination.exists() or receipt_path.exists():
        if not destination.is_file() or not receipt_path.is_file():
            raise BackupError("Incomplete prior output; operator review required")
        old = json.loads(receipt_path.read_text())
        if old.get("ciphertext_sha256") != sha256(destination) or old.get("export_id") != export_id or old.get("database_id") != db:
            raise BackupError("Existing backup receipt mismatch")
        if args.remote:
            remote_verify(destination, args.remote)
            remote_verify(receipt_path, args.remote)
        return {"database": label, "status": "EXISTING_CIPHERTEXT_VERIFIED",
                "remote_verified": bool(args.remote), "restore_test": "NOT_RUN"}
    with tempfile.TemporaryDirectory(dir=args.scratch) as tmp:
        temp = Path(tmp)
        raw = temp / "export.dir.tar.gz"
        length = download(entry["url"], raw, args.max_bytes)
        structure = inspect_archive(raw)
        plain_sha = sha256(raw)
        # Stage ciphertext on output filesystem for atomic no-overwrite publication.
        with tempfile.TemporaryDirectory(dir=args.output) as staging:
            sealed = Path(staging) / "sealed.age"
            encrypt(raw, sealed, recipient)
            receipt = {"database": label, "database_id": db, "export_id": export_id,
                       "export_created_at": entry["createdAt"], "archive_bytes": length,
                       "archive_sha256": plain_sha, "ciphertext_bytes": sealed.stat().st_size,
                       "ciphertext_sha256": sha256(sealed), **structure}
            os.link(sealed, destination)
            save_receipt(receipt_path, receipt)
    if args.remote:
        remote_verify(destination, args.remote)
        remote_verify(receipt_path, args.remote)
    return {"database": label, "status": "ENCRYPTED_ARCHIVE_SAVED",
            "archive_bytes": length, "table_data_members": structure["table_data_members"],
            "remote_verified": bool(args.remote), "restore_test": "NOT_RUN"}

def main():
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output", type=Path, required=True, help="Private persistent directory outside Render")
    p.add_argument("--scratch", type=Path, required=True, help="Private encrypted temporary filesystem")
    p.add_argument("--remote", help="Optional owner-controlled rclone remote:path, already configured")
    p.add_argument("--database", choices=DATABASES, action="append")
    p.add_argument("--fresh-hours", type=int, default=24)
    p.add_argument("--wait-seconds", type=int, default=900)
    p.add_argument("--max-bytes", type=int, default=MAX_DOWNLOAD)
    args = p.parse_args()
    token = os.getenv("RENDER_BACKUP_API_KEY", "").strip()
    recipient = os.getenv("VETO_VAULT_AGE_RECIPIENT", "").strip()
    if not token or not re.fullmatch(r"age1[0-9a-z]{58}", recipient):
        p.error("Set Render export API credential and founder's age public recipient")
    if not shutil.which("age") or (args.remote and not shutil.which("rclone")):
        p.error("Required encryption or remote client is missing")
    if not (1 <= args.fresh_hours <= 24 and 10 <= args.wait_seconds <= 1800 and 1 <= args.max_bytes <= MAX_DOWNLOAD):
        p.error("Invalid limits")
    for directory in (args.output, args.scratch):
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        if directory.is_symlink() or directory.stat().st_mode & 0o077:
            p.error("Output and scratch must be private directories")
    with (args.output / ".backup.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            p.error("A backup process is already running")
        failed = False
        for label in dict.fromkeys(args.database or DATABASES):
            try:
                print(json.dumps(backup_one(label, DATABASES[label], args, token, recipient)), flush=True)
            except Exception as exc:
                # Exceptions can contain signed URLs or credentials; never print them.
                print(json.dumps({"database": label, "status": "FAILED",
                                  "error_type": type(exc).__name__}), flush=True)
                failed = True
        return int(failed)

if __name__ == "__main__":
    sys.exit(main())
