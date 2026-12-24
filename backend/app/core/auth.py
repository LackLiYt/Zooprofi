from typing import Any

import jwt
from fastapi import HTTPException, status
from jwt import PyJWKClient

from app.config import settings

_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = PyJWKClient(settings.clerk_jwks_url, cache_keys=True)
    return _jwks_client


def verify_token(token: str) -> dict[str, Any]:
    try:
        if settings.clerk_jwks_url:
            signing_key = _get_jwks_client().get_signing_key_from_jwt(token)
            kwargs: dict[str, Any] = {
                "algorithms": ["RS256"],
                "options": {"verify_aud": False},
            }
            if settings.clerk_issuer:
                kwargs["issuer"] = settings.clerk_issuer
            return jwt.decode(token, signing_key.key, **kwargs)
        # shortcut: legacy HS256 fallback keeps local tests/dev working until CLERK_JWKS_URL is set; remove after Clerk is the only issuer in every env.
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        )
