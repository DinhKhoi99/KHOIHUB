from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_ROOT_DIR = Path(r"D:\app\TienLoi\KHOIHUB")


class AppConfig(BaseSettings):
    """Runtime configuration loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_prefix="KHOIHUB_",
        env_file=str(DEFAULT_ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "KHOIHUB"
    module_name: str = "KHOIHUB STREAM"
    version: str = "1.0.0"

    root_dir: Path = Field(default=DEFAULT_ROOT_DIR)
    storage_dir: Path | None = None
    downloads_dir: Path | None = None

    api_host: str = "127.0.0.1"
    api_port: int = 8000
    web_host: str = "127.0.0.1"
    web_port: int = 3000

    lan_access: bool = False
    cloud_mode: bool = False
    access_token: str = ""
    cors_origins: str = ""

    max_concurrent_downloads: int = 2
    preserve_original_streams: bool = True
    file_ttl_minutes: int = 0
    max_filesize_mb: int = 0

    ffmpeg_path: str = ""
    ffprobe_path: str = ""
    node_path: str = ""
    deno_path: str = ""

    database_url: str = ""

    @property
    def resolved_storage_dir(self) -> Path:
        return (self.storage_dir or (self.root_dir / "storage")).resolve()

    @property
    def resolved_downloads_dir(self) -> Path:
        return (self.downloads_dir or (self.resolved_storage_dir / "downloads")).resolve()

    @property
    def temp_dir(self) -> Path:
        return (self.resolved_storage_dir / "temp").resolve()

    @property
    def thumbnails_dir(self) -> Path:
        return (self.resolved_storage_dir / "thumbnails").resolve()

    @property
    def database_dir(self) -> Path:
        return (self.resolved_storage_dir / "database").resolve()

    @property
    def logs_dir(self) -> Path:
        return (self.resolved_storage_dir / "logs").resolve()

    @property
    def tools_ffmpeg_bin_dir(self) -> Path:
        return (self.root_dir / "tools" / "ffmpeg" / "bin").resolve()

    @property
    def resolved_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        db_file = self.database_dir / "khoihub.db"
        return f"sqlite:///{db_file.as_posix()}"

    def ensure_directories(self) -> None:
        for directory in (
            self.resolved_storage_dir,
            self.resolved_downloads_dir,
            self.temp_dir,
            self.thumbnails_dir,
            self.database_dir,
            self.logs_dir,
        ):
            directory.mkdir(parents=True, exist_ok=True)


@lru_cache(maxsize=1)
def get_config() -> AppConfig:
    cfg = AppConfig()
    cfg.ensure_directories()
    return cfg
