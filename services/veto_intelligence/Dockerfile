FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY pyproject.toml README.md ./
COPY veto_intelligence ./veto_intelligence
RUN pip install --no-cache-dir .
USER 65532:65532
ENTRYPOINT ["veto-intelligence"]
