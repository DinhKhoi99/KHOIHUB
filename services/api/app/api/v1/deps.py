from __future__ import annotations

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.security import (
    is_ip_loopback,
    is_ip_private_lan,
    verify_session_cookie_value,
)
from app.database.session import get_db
from app.services.settings_service import (
    get_settings,
    get_stored_secret_hash,
    verify_access_secret,
)

SESSION_COOKIE_NAME = "khoihub_session"


def extract_client_ip(request: Request) -> str:
    return (request.client.host if request.client else "") or ""


def is_authenticated_request(request: Request, db: Session) -> tuple[bool, bool, bool]:
    """
    Returns (is_local, is_authenticated, auth_required).
    Enforces:
      - Loopback clients (127.0.0.1 / ::1 / localhost) are always permitted locally.
      - Public (non-private) client IPs are strictly denied.
      - Non-loopback private LAN clients require `lan_access_enabled=True` AND valid secret/cookie.
    """
    client_ip = extract_client_ip(request)
    if is_ip_loopback(client_ip):
        return True, True, False

    settings = get_settings(db)
    if not is_ip_private_lan(client_ip):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: KHOIHUB does not permit connections from public Internet IP addresses.",
        )

    if not settings.lan_access_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="LAN Access is currently disabled. Enable LAN Access in KHOIHUB Settings on the host PC.",
        )

    stored_hash = get_stored_secret_hash(db)
    if not stored_hash:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="LAN authentication credential has not been configured on the host PC.",
        )

    # Check HttpOnly session cookie
    cookie_val = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_val and verify_session_cookie_value(cookie_val, stored_hash):
        return False, True, True

    # Check X-Khoihub-Token or Authorization: Bearer <secret>
    token = request.headers.get("X-Khoihub-Token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()

    if token and verify_access_secret(db, token):
        return False, True, True

    return False, False, True


def require_access(request: Request, db: Session = Depends(get_db)) -> None:
    _, authenticated, _ = is_authenticated_request(request, db)
    if not authenticated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for LAN access. Please sign in with the KHOIHUB access password/token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def require_local_only(request: Request) -> None:
    client_ip = extract_client_ip(request)
    if not is_ip_loopback(client_ip):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action is only permitted from the local host PC.",
        )
