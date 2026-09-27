FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    VETO_HEALTH_HOST=0.0.0.0 \
    VETO_HEALTH_PORT=8080
WORKDIR /app
COPY pyproject.toml README.md ./
COPY veto_intelligence ./veto_intelligence
COPY clickhouse ./clickhouse
RUN python -m compileall -q veto_intelligence && pip install --no-cache-dir .
USER 65532:65532
EXPOSE 8080
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=20s --timeout=3s --start-period=20s --retries=3 CMD ["python","-c","import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/healthz', timeout=2).read()"]
ENTRYPOINT ["veto-intelligence"]
