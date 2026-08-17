from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.admin.orders import router as admin_orders_router
from app.api.admin.products import router as admin_products_router
from app.api.admin.users import router as admin_users_router
from app.api.brands import router as brands_router
from app.api.cart import router as cart_router
from app.api.categories import router as categories_router
from app.api.health import router as health_router
from app.api.orders import router as orders_router
from app.api.payments import router as payments_router
from app.api.products import router as products_router
from app.api.reviews import router as reviews_router
from app.api.users import router as users_router
from app.api.addresses import router as addresses_router
from app.api.wishlist import router as wishlist_router
from app.api.promos import router as promos_router
from app.api.sync.excel import router as sync_excel_router
from app.config import settings
from app.core.cache import close_redis
from app.core.logging import setup_logging
from app.core.monitoring import setup_monitoring
from app.core.rate_limit import RateLimitMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    yield
    await close_redis()


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
)

# Middleware order: rate limiter first, then CORS
app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.site_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Monitoring (Prometheus + Sentry)
setup_monitoring(app)

# Public
app.include_router(health_router, prefix="/api", tags=["health"])
app.include_router(products_router, prefix="/api", tags=["products"])
app.include_router(categories_router, prefix="/api", tags=["categories"])
app.include_router(brands_router, prefix="/api", tags=["brands"])
app.include_router(orders_router, prefix="/api", tags=["orders"])
app.include_router(reviews_router, prefix="/api", tags=["reviews"])
app.include_router(payments_router, prefix="/api", tags=["payments"])
app.include_router(cart_router, prefix="/api", tags=["cart"])
app.include_router(users_router, prefix="/api", tags=["users"])
app.include_router(wishlist_router, prefix="/api", tags=["wishlist"])
app.include_router(addresses_router, prefix="/api", tags=["addresses"])
app.include_router(promos_router, prefix="/api", tags=["promos"])

# Admin
app.include_router(admin_products_router, prefix="/api/admin", tags=["admin-products"])
app.include_router(admin_orders_router, prefix="/api/admin", tags=["admin-orders"])
app.include_router(admin_users_router, prefix="/api/admin", tags=["admin-users"])

# Sync / Excel
app.include_router(sync_excel_router, prefix="/api/sync", tags=["sync"])
