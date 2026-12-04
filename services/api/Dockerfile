# KHOIHUB Backend Container (Render Free / Oracle Cloud / Self-Hosted VPS)
# Bundles Python 3.12 + FFmpeg/FFprobe + Deno (for yt-dlp YouTube 4K EJS) + FastAPI
FROM denoland/deno:bin AS deno_bin

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    KHOIHUB_ROOT_DIR=/app \
    KHOIHUB_STORAGE_DIR=/app/storage \
    KHOIHUB_DOWNLOADS_DIR=/app/storage/downloads \
    KHOIHUB_API_HOST=0.0.0.0 \
    KHOIHUB_API_PORT=8000 \
    KHOIHUB_DENO_PATH=/usr/local/bin/deno

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=deno_bin /deno /usr/local/bin/deno

WORKDIR /app/services/api

COPY services/api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY services/api/app ./app

RUN mkdir -p /app/storage/downloads /app/storage/temp /app/storage/thumbnails /app/storage/database /app/storage/logs

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
