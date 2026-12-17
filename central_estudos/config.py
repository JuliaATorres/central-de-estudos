"""Configuration management for Central de Estudos."""
import os
from pathlib import Path
from functools import lru_cache
from typing import Optional

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_database_url() -> str:
    """Generate default SQLite database URL."""
    localappdata = os.getenv('LOCALAPPDATA')
    if localappdata:
        base = str(Path(localappdata)).replace('\\', '/')
    else:
        base = str(Path.home() / '.local' / 'state')
    return f"sqlite:///{base}/CentralDeEstudos/central.db"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "Central de Estudos"
    app_version: str = "0.2.0"
    debug: bool = False
    environment: str = "development"  # development, staging, production

    # API Security
    api_token: str = Field(
        default="",
        description="Bearer token for API authentication (min 32 chars)",
    )
    api_token_header: str = "Authorization"

    # Server
    host: str = "127.0.0.1"
    port: int = 8000
    workers: int = 1

    # Paths
    base_dir: Path = Field(
        default_factory=lambda: Path(__file__).resolve().parent.parent,
        description="Project root directory",
    )
    data_dir: Path = Field(
        default_factory=lambda: Path(os.getenv("LOCALAPPDATA", ""))
        / "CentralDeEstudos"
        if os.getenv("LOCALAPPDATA")
        else Path.home() / ".local" / "state" / "CentralDeEstudos",
        description="Data directory for catalog, jobs, uploads",
    )
    materials_dir: Path = Field(
        default_factory=lambda: Path(__file__).resolve().parent.parent / "materiais",
        description="Generated materials directory",
    )
    engine_script: Path = Field(
        default_factory=lambda: Path(__file__).resolve().parent.parent
        / "gerador_estudos_v05c.py",
        description="Path to the engine script",
    )

    # Database (SQLite for MVP, PostgreSQL/Neon for production)
    database_url: str = Field(
        default_factory=lambda: _default_database_url(),
        description="Database connection URL",
    )
    database_echo: bool = False

    # NotebookLM CLI
    notebooklm_cli: str = "notebooklm"
    notebooklm_timeout: int = 7200  # seconds
    cli_encoding: str = "utf-8"

    # Google Drive
    drive_credentials_path: Path = Field(
        default_factory=lambda: Path(__file__).resolve().parent.parent
        / "credentials.json",
        description="OAuth Desktop credentials JSON",
    )
    drive_token_dir: Path = Field(
        default_factory=lambda: Path(os.getenv("LOCALAPPDATA", ""))
        / "CentralDeEstudos"
        if os.getenv("LOCALAPPDATA")
        else Path.home() / ".config" / "CentralDeEstudos",
        description="Directory for Drive OAuth tokens",
    )
    drive_scope: str = "https://www.googleapis.com/auth/drive.file"
    drive_root_folder: str = "Central de Estudos"

    # Upload limits
    max_upload_size: int = 100 * 1024 * 1024  # 100 MiB
    allowed_mime_types: list[str] = ["application/pdf"]

    # Queue limits
    max_queue_size: int = 16
    job_timeout: int = 3600  # seconds

    # CORS
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    )

    # Frontend (for production)
    frontend_url: str = "http://localhost:5173"
    # Base path for frontend (for GitHub Pages deployment)
    frontend_base_path: str = "/"

    @model_validator(mode='after')
    def validate_and_create_dirs(self) -> 'Settings':
        """Validate and create directories after initialization."""
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.materials_dir.mkdir(parents=True, exist_ok=True)
        self.drive_token_dir.mkdir(parents=True, exist_ok=True)

        # Allow short tokens in testing environment
        if len(self.api_token) < 32 and self.environment not in ("testing", "development"):
            raise ValueError(
                "CENTRAL_API_TOKEN must be at least 32 characters"
            )
        return self

    @property
    def catalog_path(self) -> Path:
        """Path to the legacy catalog JSON file."""
        return self.data_dir / "catalogo.json"

    @property
    def jobs_dir(self) -> Path:
        """Directory for job persistence."""
        path = self.data_dir / "jobs"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def staging_dir(self) -> Path:
        """Directory for staging uploads."""
        path = self.data_dir / "staging"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def lock_file(self) -> Path:
        """Path to the server lock file."""
        return self.data_dir / "server.lock"


# Global settings instance
_current_settings: Settings | None = None


def get_settings() -> Settings:
    """Get current settings instance."""
    global _current_settings
    if _current_settings is None:
        _current_settings = Settings()
    return _current_settings


def reset_settings() -> None:
    """Reset settings instance (for testing)."""
    global _current_settings
    _current_settings = None


# For backward compatibility - this will be updated by reset_settings()
settings: Settings = Settings()