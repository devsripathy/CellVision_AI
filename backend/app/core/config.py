"""Application configuration for CellVision AI."""

from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Runtime settings for the CellVision AI computational backend."""

    app_name: str = "CellVision AI"
    app_version: str = "1.0.0"
    api_prefix: str = "/api/v1"
    max_upload_bytes: int = 256 * 1024 * 1024  # 256 MB hard limit per upload
    max_frames_per_sequence: int = 500
    max_image_pixels: int = 4096 * 4096
    workspace_root: Path = Path(__file__).resolve().parents[3]
    datasets_dir: Path = Path(__file__).resolve().parents[3] / "datasets"
    storage_dir: Path = Path(__file__).resolve().parents[2] / "storage"
    results_dir: Path = Path(__file__).resolve().parents[3] / "results"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]


settings = Settings()
settings.storage_dir.mkdir(parents=True, exist_ok=True)
settings.results_dir.mkdir(parents=True, exist_ok=True)
