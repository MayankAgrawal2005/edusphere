import os
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_env: str = os.getenv("APP_ENV", "development")
    port: int = int(os.getenv("PORT", "8000"))
    internal_service_token: str = os.getenv(
        "INTERNAL_SERVICE_TOKEN", "dev-internal-service-token-change-me"
    )
    log_level: str = os.getenv("LOG_LEVEL", "info")


settings = Settings()
