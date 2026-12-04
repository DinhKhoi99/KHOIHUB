# Optional Docker container for deploying KHOIHUB Backend (FastAPI + yt-dlp + FFmpeg + Node.js)
# to a personal VPS, Render, or Railway instance if desired.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    KHOIHUB_ROOT_DIR=/app \
    KHOIHUB_STORAGE_DIR=/app/storage \
    KHOIHUB_DOWNLOADS_DIR=/app/storage/downloads \
    KHOIHUB_API_HOST=0.0.0.0 \
    KHOIHUB_API_PORT=8000

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg nodejs curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/services/api

COPY services/api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY services/api/app ./app

RUN mkdir -p /app/storage/downloads /app/storage/temp /app/storage/thumbnails /app/storage/database /app/storage/logs

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
