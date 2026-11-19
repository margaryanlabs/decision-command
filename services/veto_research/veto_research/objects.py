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

    def get(self, checksum: str) -> bytes:
        _valid(checksum)
        return _verify(checksum, (self.root / checksum).read_bytes())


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

    def get(self, checksum: str) -> bytes:
        _valid(checksum)
        response = self.client.get_object(Bucket=self.bucket, Key=f"research/v1/{checksum}")
        with response["Body"] as stream:
            return _verify(checksum, stream.read())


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
