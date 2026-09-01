FROM python:3.12-slim

ARG KRONOS_REPO_COMMIT=67b630e67f6a18c9e9be918d9b4337c960db1e9a
ENV PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    KRONOS_SOURCE_DIR=/opt/kronos \
    KRONOS_REPO_COMMIT=${KRONOS_REPO_COMMIT} \
    HF_HOME=/opt/huggingface

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt /app/requirements.txt

RUN python -m pip install --upgrade pip \
    && python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.7.1 \
    && python -m pip install -r /app/requirements.txt

RUN git clone https://github.com/shiyu-coder/Kronos.git /opt/kronos \
    && cd /opt/kronos \
    && git checkout "${KRONOS_REPO_COMMIT}" \
    && test "$(git rev-parse HEAD)" = "${KRONOS_REPO_COMMIT}" \
    && rm -rf /opt/kronos/.git

COPY app.py /app/app.py

EXPOSE 8080
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8080}"]
