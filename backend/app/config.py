from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False)

    # App
    app_name: str = "Zooprofi API"
    debug: bool = False

    # Supabase (Postgres only after Clerk cutover)
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    # Clerk (auth provider)
    clerk_jwks_url: str = ""
    clerk_issuer: str = ""

    # Database (asyncpg connection string to Supabase Postgres)
    database_url: str

    # WayForPay
    wayforpay_merchant_account: str = ""
    wayforpay_secret_key: str = ""

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Temporal
    temporal_host: str = "localhost:7233"
    temporal_task_queue: str = "sync-tasks"

    # Rate limiting
    rate_limit_enabled: bool = True
    rate_limit_requests: int = 30
    rate_limit_window: int = 60  # seconds
    # Backend: "auto" (Redis, fallback to in-memory), "redis", "memory"
    rate_limit_backend: str = "auto"

    # File upload
    max_upload_size_mb: int = 10

    # Sentry
    sentry_dsn: str = ""

    # Email / SMTP
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_from_name: str = "Zooprofi"

    # Azure AD / Graph API (Excel Sync)
    azure_tenant_id: str = ""
    azure_client_id: str = ""
    azure_client_secret: str = ""
    onedrive_site_id: str = ""
    onedrive_drive_id: str = ""
    onedrive_item_id: str = ""
    onedrive_table_name: str = "Products"

    # Webhook / Sync
    webhook_secret: str = ""
    site_url: str = "http://localhost:3000"


settings = Settings()
