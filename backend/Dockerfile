FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/tmp/hf_cache \
    PYTHAINLP_DATA_DIR=/tmp/pythainlp-data

RUN useradd -m -u 1000 appuser

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=1000:1000 app ./app

RUN mkdir -p /tmp/hf_cache /tmp/pythainlp-data && chown -R 1000:1000 /tmp/hf_cache /tmp/pythainlp-data

USER 1000

EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
