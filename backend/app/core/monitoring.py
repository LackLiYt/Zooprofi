import sentry_sdk
from prometheus_fastapi_instrumentator import Instrumentator

from app.config import settings


def setup_monitoring(app):
    # Prometheus
    instrumentator = Instrumentator(
        should_group_status_codes=True,
        should_ignore_untemplated=True,
        should_respect_env_var=True,
        env_var_name="PROMETHEUS_METRICS_ENABLED",
    )
    instrumentator.instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)

    # Sentry
    if settings.sentry_dsn:
        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            environment="production" if not settings.debug else "development",
            traces_sample_rate=0.1,
            profiles_sample_rate=0.1,
        )
