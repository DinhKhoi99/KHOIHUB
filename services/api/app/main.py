from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import router as api_v1_router
from app.core.config import get_config
from app.core.logging import get_logger, setup_logging
from app.database.session import init_db
from app.workers.download_worker import worker_manager

setup_logging()
logger = get_logger("main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = get_config()
    cfg.ensure_directories()
    init_db()
    worker_manager.start()
    logger.info("KHOIHUB API v%s ready at %s:%s", cfg.version, cfg.api_host, cfg.api_port)
    try:
        yield
    finally:
        worker_manager.stop()
        logger.info("KHOIHUB API shutdown complete.")


def create_app() -> FastAPI:
    cfg = get_config()
    app = FastAPI(
        title="KHOIHUB Ecosystem API",
        description=(
            "Modular personal platform backend powering KHOIHUB STREAM — Ultimate Video Downloader. "
            "Preserves original streams with lossless FFmpeg stream copy and FFprobe verification."
        ),
        version=cfg.version,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/api/v1/openapi.json",
        lifespan=lifespan,
    )

    # Allow localhost, private RFC1918 LAN, and (only when cloud_mode=True) configured cloud origins
    extra_origins = [
        o.strip().rstrip("/")
        for o in (cfg.cors_origins or "").split(",")
        if o.strip()
    ]
    base_origins = [
        f"http://localhost:{cfg.web_port}",
        f"http://127.0.0.1:{cfg.web_port}",
        f"https://localhost:{cfg.web_port}",
        *extra_origins,
    ]
    if cfg.cloud_mode:
        origin_regex = (
            r"^https://([a-zA-Z0-9-]+\.vercel\.app|[a-zA-Z0-9-]+\.github\.io)$|"
            r"^https?://(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
            r"172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$"
        )
    else:
        origin_regex = (
            r"^https?://("
            r"192\.168\.\d{1,3}\.\d{1,3}|"
            r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
            r"172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}"
            r")(:\d+)?$"
        )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=base_origins,
        allow_origin_regex=origin_regex,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-Khoihub-Token"],
        expose_headers=["Content-Disposition", "Content-Length", "Content-Range"],
    )

    app.include_router(api_v1_router)

    @app.get("/", tags=["Root"])
    def root():
        return {
            "name": cfg.app_name,
            "module": cfg.module_name,
            "version": cfg.version,
            "docs": "/docs",
            "api": "/api/v1",
        }

    return app


app = create_app()
