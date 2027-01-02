FROM python:3.12-slim-bookworm@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 TZ=UTC
WORKDIR /srv/veto
COPY pyproject.toml README.md ./
COPY veto_intelligence/ veto_intelligence/
RUN python -m pip install --no-cache-dir ".[quant-api]" && python -m pip check && chmod -R a+rX /srv/veto
USER 65532:65532
ENTRYPOINT ["python","-m","uvicorn","veto_intelligence.quant_v3.api:app","--host","0.0.0.0","--port","8080","--workers","1","--no-proxy-headers","--no-access-log","--limit-concurrency","25"]
