from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_config
from app.core.security import (
    is_ip_loopback,
    is_ip_private_lan,
    verify_session_cookie_value,
    verify_signed_ticket,
)
from app.database.session import get_db
from app.services.settings_service import (
    get_settings,
    get_stored_secret_hash,
    verify_access_secret,
)

SESSION_COOKIE_NAME = "khoihub_session"

# Simple in-memory sliding-window rate limiter for /auth/login brute-force defense
_login_lock = threading.Lock()
_login_attempts: dict[str, deque[float]] = defaultdict(deque)
LOGIN_WINDOW_SECONDS = 60.0
LOGIN_MAX_ATTEMPTS = 10


def check_login_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    key = client_ip or "unknown"
    with _login_lock:
        dq = _login_attempts[key]
        while dq and (now - dq[0]) > LOGIN_WINDOW_SECONDS:
            dq.popleft()
        if len(dq) >= LOGIN_MAX_ATTEMPTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts. Please wait 60 seconds and try again.",
            )
        dq.append(now)


def extract_client_ip(request: Request) -> str:
    cfg = get_config()
    if cfg.cloud_mode:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return (request.client.host if request.client else "") or ""


def is_authenticated_request(
    request: Request,
    db: Session,
    ticket_purpose: Optional[str] = None,
) -> tuple[bool, bool, bool]:
    """
    Returns (is_local, is_authenticated, auth_required).
    Enforces:
      - In Local/LAN mode (cloud_mode=False):
        * Loopback clients are permitted locally.
        * Public Internet client IPs are strictly denied (403).
        * Private LAN clients require lan_access_enabled=True AND valid secret/cookie/ticket.
      - In Cloud mode (cloud_mode=True):
        * Internet clients are permitted ONLY with a configured access password/token.
        * Never grants local PC privileges (is_local=False).
    """
    cfg = get_config()
    client_ip = extract_client_ip(request)

    if not cfg.cloud_mode:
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
            detail="Access password/token has not been configured on this KHOIHUB server.",
        )

    # 1. Check HttpOnly session cookie
    cookie_val = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_val and verify_session_cookie_value(cookie_val, stored_hash):
        return False, True, True

    # 2. Check X-Khoihub-Token or Authorization: Bearer <secret>
    token = request.headers.get("X-Khoihub-Token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()

    if token and verify_access_secret(db, token):
        return False, True, True

    # 3. Check scoped short-lived signed ticket (for SSE / direct file download across origins)
    if ticket_purpose:
        ticket = request.query_params.get("ticket")
        if ticket and verify_signed_ticket(ticket, stored_hash, ticket_purpose):
            return False, True, True

    return False, False, True


def require_access(request: Request, db: Session = Depends(get_db)) -> None:
    _, authenticated, _ = is_authenticated_request(request, db)
    if not authenticated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please enter the KHOIHUB access password/token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def require_local_only(request: Request) -> None:
    cfg = get_config()
    if cfg.cloud_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This host-PC action is disabled in Cloud Mode.",
        )
    client_ip = extract_client_ip(request)
    if not is_ip_loopback(client_ip):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action is only permitted from the local host PC.",
        )
