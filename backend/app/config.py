from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False)

    # App
    app_name: str = "Zooprofi API"
    debug: bool = False

    # Supabase
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    # Database (asyncpg connection string to Supabase Postgres)
    database_url: str

    # WayForPay
    wayforpay_merchant_account: str = ""
    wayforpay_secret_key: str = ""

    # Webhook / Sync
    webhook_secret: str = ""
    site_url: str = "http://localhost:3000"


settings = Settings()
