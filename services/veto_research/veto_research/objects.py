"""Immutable artifacts, with an opt-in filesystem backend for local QA."""
from pathlib import Path
from tempfile import NamedTemporaryFile
import os
import re

from .market import digest


class FilesystemObjects:
    def __init__(self, root):
        self.root = Path(root).resolve()

    def put(self, content: bytes) -> str:
        checksum = digest(content)
        target = self.root / checksum
        self.root.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=self.root, delete=False) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        try:
            try:
                os.link(handle.name, target)
            except FileExistsError:
                if self.get(checksum) != content:
                    raise ValueError("immutable object mismatch")
        finally:
            os.unlink(handle.name)
        return checksum

    def get(self, checksum: str, *, max_bytes: int | None = None) -> bytes:
        _valid(checksum)
        with (self.root / checksum).open("rb") as stream:
            return _verify(checksum, _read(stream, max_bytes))


class S3Objects:
    def __init__(self, client, bucket):
        self.client, self.bucket = client, bucket

    def put(self, content: bytes) -> str:
        from botocore.exceptions import ClientError
        checksum = digest(content)
        try:
            self.client.put_object(Bucket=self.bucket, Key=f"research/v1/{checksum}", Body=content, IfNoneMatch="*")
        except ClientError as error:
            status = error.response["ResponseMetadata"]["HTTPStatusCode"]
            if status != 412 or self.get(checksum) != content:
                raise
        return checksum

    def get(self, checksum: str, *, max_bytes: int | None = None) -> bytes:
        _valid(checksum)
        _limit(max_bytes)
        response = self.client.get_object(Bucket=self.bucket, Key=f"research/v1/{checksum}")
        with response["Body"] as stream:
            length = response.get("ContentLength")
            if max_bytes is not None and isinstance(length,int) and length>max_bytes:
                raise ValueError("artifact exceeds read limit")
            return _verify(checksum, _read(stream, max_bytes))


def _limit(max_bytes):
    if max_bytes is not None and (type(max_bytes) is not int or max_bytes<=0):
        raise ValueError("invalid artifact read limit")


def _read(stream,max_bytes):
    _limit(max_bytes)
    if max_bytes is None:
        return stream.read()
    data=stream.read(max_bytes+1)
    if len(data)>max_bytes:
        raise ValueError("artifact exceeds read limit")
    return data


def _valid(checksum):
    if not re.fullmatch(r"[a-f0-9]{64}", checksum):
        raise ValueError("invalid artifact checksum")


def _verify(checksum, data):
    if digest(data) != checksum:
        raise ValueError("immutable object checksum mismatch")
    return data


def configured_objects():
    if os.getenv("VETO_RESEARCH_LOCAL_OBJECTS"):
        if os.getenv("VETO_RESEARCH_ENV") != "local":
            raise RuntimeError("local object storage requires local mode")
        return FilesystemObjects(os.environ["VETO_RESEARCH_LOCAL_OBJECTS"])
    import boto3
    return S3Objects(boto3.client("s3", endpoint_url=os.environ["VETO_RESEARCH_S3_ENDPOINT"]), os.environ["VETO_RESEARCH_S3_BUCKET"])
