"""Main entry point for Central de Estudos API."""
import uvicorn
from .config import settings
from .api import app


def main():
    """Run the API server."""
    uvicorn.run(
        "central_estudos.api:app",
        host=settings.host,
        port=settings.port,
        workers=settings.workers,
        reload=settings.debug,
        log_level="info" if not settings.debug else "debug",
    )


if __name__ == "__main__":
    main()