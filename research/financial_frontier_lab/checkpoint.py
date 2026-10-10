"""Portable, bounded, fail-closed research checkpoint (VETO Financial Frontier v0.8).

A checkpoint preserves previously observed E1a experiments across EPHEMERAL
worker hosts. It is a private research artifact, not a public scientific
publication, provider attestation, authentication proof, or long-term backup.

A manifest of SHA256 checksums proves local byte consistency ONLY. Do not
assume trusted upstream data, scientific independence or archive origin.
"""
from __future__ import annotations

from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import sqlite3
import tempfile
import zipfile

VERSION = "financial-frontier-checkpoint-v0.8"
MAX_ARCHIVE_BYTES = 35_000_000
MAX_TOTAL_UNPACKED = 100_000_000
MAX_FILES = 900
MAX_FILE_BYTES = 9_000_000
ALLOWED = re.compile(
    r"(?:registry\.sqlite3|mission-manifest\.json|"
    r"datasets/[a-f0-9]{64}\.csv|"
    r"prospective-datasets/[a-f0-9]{64}\.csv|"
    r"(?:preregistrations|prospective-results)/[a-f0-9]{64}\.json|"
    r"binance_futures_(?:BTCUSDT|ETHUSDT|SOLUSDT)_15m(?:\.csv|\.receipt\.json)|"
    r"(?:missions|cycles|experiments|worker-runs|scientific-memory)/[A-Za-z0-9_-]{1,88}\.json)"
)
EXCLUDED_PRIVATE_CONTENT = ("agent-reviews/",)


def _allow(name: str) -> bool:
    return bool(ALLOWED.fullmatch(name))


def _hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _canonical(obj: object) -> bytes:
    return (json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def _sqlite_check(db: Path):
    if not db.is_file() or db.is_symlink() or db.stat().st_size > MAX_FILE_BYTES:
        raise ValueError("Research registry missing, symlinked or oversized")
    # Read-only database integrity check, no schema changes.
    uri = "file:" + db.resolve().as_posix() + "?mode=ro"
    con = sqlite3.connect(uri, uri=True, timeout=4)
    try:
        row = con.execute("PRAGMA quick_check").fetchone()
        if not row or row[0] != "ok":
            raise ValueError("Research SQLite consistency failed")
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"hypotheses", "experiments"}.issubset(tables):
            raise ValueError("Research registry tables missing")
    finally:
        con.close()


def _read_inputs(home: Path) -> list[tuple[str, bytes]]:
    if not home.is_dir() or home.is_symlink():
        raise ValueError("Checkpoint requires an existing nonsymlink research home")
    db = home / "registry.sqlite3"
    _sqlite_check(db)
    items = []
    for root, dirs, files in os.walk(home, followlinks=False):
        root_path = Path(root)
        for d in dirs:
            if (root_path / d).is_symlink():
                raise ValueError("Refuse symlinked research directory")
        for file in files:
            item = root_path / file
            rel = item.relative_to(home).as_posix()
            if not _allow(rel):
                # Private AI dialogue, arbitrary files and checkpoint archives
                # must never be included in a shared Actions research artifact.
                continue
            if item.is_symlink() or not item.is_file() or item.stat().st_size > MAX_FILE_BYTES:
                raise ValueError("Invalid research checkpoint source file")
            if len(items) >= MAX_FILES:
                raise ValueError("Research checkpoint file limit exceeded")
            if rel == "registry.sqlite3":
                # Capture a transactionally consistent SQLite image, including
                # committed WAL pages. Reading the .sqlite3 file directly can
                # silently drop experiment history in WAL mode.
                with tempfile.TemporaryDirectory(prefix=".frontier-db-backup-") as tmp:
                    snapshot = Path(tmp) / "snapshot.sqlite3"
                    source = sqlite3.connect("file:" + item.resolve().as_posix() + "?mode=ro", uri=True, timeout=4)
                    target = sqlite3.connect(snapshot)
                    try:
                        source.backup(target)
                    finally:
                        target.close()
                        source.close()
                    snapshot_bytes = snapshot.read_bytes()
                    if len(snapshot_bytes) > MAX_FILE_BYTES:
                        raise ValueError("SQLite transaction snapshot too large")
                    items.append((rel, snapshot_bytes))
            else:
                items.append((rel, item.read_bytes()))
    items.sort(key=lambda x: x[0])
    if not any(name == "registry.sqlite3" for name, _ in items):
        raise ValueError("Research SQLite snapshot missing")
    if sum(len(payload) for _, payload in items) > MAX_TOTAL_UNPACKED:
        raise ValueError("Unpacked research checkpoint too large")
    return items


def _zip_member(name: str, payload: bytes) -> tuple[zipfile.ZipInfo, bytes]:
    info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o600 << 16
    return info, payload


def create_checkpoint(home: Path, target: Path) -> dict:
    """Create one complete, checksummed archive, never modify the source tree."""
    items = _read_inputs(home)
    records = [{
        "path": path, "size": len(payload), "sha256": _hash(payload),
    } for path, payload in items]
    manifest = {
        "version": VERSION,
        "source": "LOCAL_RESEARCH_REGISTRY_NOT_EXTERNAL_ATTESTATION",
        "scientificAuthority": "RESEARCH_ONLY",
        "productionAdmission": "BLOCKED",
        "independentReplication": False,
        "scientificDiscoveries": [],
        "files": records,
    }
    manifest["manifestSha256"] = _hash(_canonical(manifest))
    if target.exists() or target.is_symlink():
        raise ValueError("Refuse to overwrite a pre-existing scientific checkpoint")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(prefix="frontier-checkpoint-", suffix=".zip",
                                     dir=target.parent, delete=False) as tmp:
        provisional = Path(tmp.name)
    try:
        with zipfile.ZipFile(provisional, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zipfile_out:
            for name, payload in items:
                info, content = _zip_member(name, payload)
                zipfile_out.writestr(info, content)
            info, content = _zip_member("manifest.json", _canonical(manifest))
            zipfile_out.writestr(info, content)
        if provisional.stat().st_size > MAX_ARCHIVE_BYTES:
            raise ValueError("Compressed research checkpoint exceeds size ceiling")
        # Before publishing an archive, verify it completely as if untrusted.
        _verify_archive(provisional)
        os.replace(provisional, target)
    finally:
        provisional.unlink(missing_ok=True)
    return {
        "status": "PRIVATE_RESEARCH_CHECKPOINT_CREATED",
        "path": str(target),
        "manifestSha256": manifest["manifestSha256"],
        "files": len(records),
        "bytes": target.stat().st_size,
        "researchAuthority": "RESEARCH_ONLY",
        "productionAdmission": "BLOCKED",
    }


def _verify_archive(path: Path) -> tuple[dict, list[tuple[str, bytes]]]:
    if not path.is_file() or path.is_symlink() or path.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("Missing, oversized or symlinked research checkpoint")
    with zipfile.ZipFile(path, "r", allowZip64=False) as archive:
        members = archive.infolist()
        if not 2 <= len(members) <= MAX_FILES + 1:
            raise ValueError("Invalid number of checkpoint files")
        names = [m.filename for m in members]
        if len(names) != len(set(names)) or names.count("manifest.json") != 1:
            raise ValueError("Duplicate/absent scientific manifest")
        for member in members:
            kind = (member.external_attr >> 16) & 0o170000
            if (member.is_dir() or member.flag_bits & 0x1 or
                    kind not in (0, 0o100000) or
                    member.file_size > MAX_FILE_BYTES or
                    member.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)):
                raise ValueError("Unsafe archive member")
            if member.filename != "manifest.json" and not _allow(member.filename):
                raise ValueError("Unapproved scientific archive path")
        if sum(m.file_size for m in members) > MAX_TOTAL_UNPACKED:
            raise ValueError("Unsafe uncompressed research archive size")
        raw_manifest = archive.read("manifest.json")
        if len(raw_manifest) > 500_000:
            raise ValueError("Oversized research archive manifest")
        manifest = json.loads(raw_manifest)
        if not isinstance(manifest, dict):
            raise ValueError("Malformed checkpoint metadata")
        checksum = manifest.get("manifestSha256")
        if not isinstance(checksum, str) or len(checksum) != 64:
            raise ValueError("Checkpoint lacks integrity checksum")
        if _hash(_canonical({k: v for k, v in manifest.items() if k != "manifestSha256"})) != checksum:
            raise ValueError("Checkpoint manifest has been changed")
        if (manifest.get("version") != VERSION or
                manifest.get("scientificAuthority") != "RESEARCH_ONLY" or
                manifest.get("productionAdmission") != "BLOCKED" or
                manifest.get("independentReplication") is not False or
                manifest.get("scientificDiscoveries") != []):
            raise ValueError("Checkpoint scientific authority mismatch")
        records = manifest.get("files")
        if not isinstance(records, list) or len(records) != len(members) - 1:
            raise ValueError("Incorrect checkpoint payload inventory")
        payloads = []
        listed = set()
        for record in records:
            if not isinstance(record, dict) or set(record) != {"path", "size", "sha256"}:
                raise ValueError("Invalid scientific file record")
            name = record["path"]
            if not isinstance(name, str) or not _allow(name) or name in listed or name not in names:
                raise ValueError("Invalid or repeated scientific archive file")
            listed.add(name)
            data = archive.read(name)
            if (type(record["size"]) is not int or len(data) != record["size"] or
                    len(data) > MAX_FILE_BYTES or
                    type(record["sha256"]) is not str or _hash(data) != record["sha256"]):
                raise ValueError("Research evidence checksum mismatch")
            payloads.append((name, data))
        if listed != set(names) - {"manifest.json"}:
            raise ValueError("Research evidence inventory incomplete")
        if "registry.sqlite3" not in listed:
            raise ValueError("Missing scientific research registry")
    return manifest, payloads


def restore_checkpoint(archive_path: Path, home: Path) -> dict:
    """Atomic directory restore into an EMPTY path. Never overwrite local work."""
    manifest, items = _verify_archive(archive_path)
    if home.is_symlink() or home.exists():
        raise ValueError("Refuse checkpoint restore over any existing research home")
    home.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".frontier-restore-", dir=home.parent))
    try:
        for rel, payload in items:
            target = staging / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("xb") as f:
                f.write(payload)
        _sqlite_check(staging / "registry.sqlite3")
        if home.exists() or home.is_symlink():
            raise ValueError("Research home appeared concurrently; refuse overwrite")
        os.rename(staging, home)
    finally:
        if staging.exists():
            shutil.rmtree(staging)
    return {
        "status": "PRIVATE_RESEARCH_CHECKPOINT_RESTORED",
        "home": str(home),
        "manifestSha256": manifest["manifestSha256"],
        "files": len(items),
        "publicPublication": False,
        "independentReplication": False,
        "productionAdmission": "BLOCKED",
    }
