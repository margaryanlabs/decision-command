FROM python:3.12-slim-bookworm@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONHASHSEED=0 OPENBLAS_NUM_THREADS=1 TZ=UTC
WORKDIR /opt/veto
COPY pyproject.toml README.md ./
COPY veto_intelligence/ veto_intelligence/
COPY clickhouse/ clickhouse/
RUN pip install --no-cache-dir ".[vps]" && python -m pip check
USER 65532:65532
ENTRYPOINT ["python", "-m", "veto_intelligence.quant_v3.vps"]
