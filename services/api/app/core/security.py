from __future__ import annotations

import hashlib
import hmac
import ipaddress
import os
import re
import secrets
import socket
from pathlib import Path
from typing import Literal, Optional, Tuple
from urllib.parse import urlparse


PlatformName = Literal["youtube", "facebook", "tiktok"]

SUPPORTED_DOMAIN_MAP: dict[str, PlatformName] = {
    "youtube.com": "youtube",
    "www.youtube.com": "youtube",
    "m.youtube.com": "youtube",
    "music.youtube.com": "youtube",
    "youtu.be": "youtube",
    "youtube-nocookie.com": "youtube",
    "www.youtube-nocookie.com": "youtube",
    "facebook.com": "facebook",
    "www.facebook.com": "facebook",
    "m.facebook.com": "facebook",
    "web.facebook.com": "facebook",
    "fb.watch": "facebook",
    "www.fb.watch": "facebook",
    "tiktok.com": "tiktok",
    "www.tiktok.com": "tiktok",
    "m.tiktok.com": "tiktok",
    "vm.tiktok.com": "tiktok",
    "vt.tiktok.com": "tiktok",
}

WINDOWS_RESERVED_NAMES = {
    "CON",
    "PRN",
    "AUX",
    "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}

ILLEGAL_FILENAME_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
MULTISPACE_RE = re.compile(r"\s+")


class SecurityError(ValueError):
    """Raised when input fails SSRF, traversal, or authorization security checks."""


def is_ip_public(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return not (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def is_ip_loopback(ip_str: Optional[str]) -> bool:
    if not ip_str:
        return False
    if ip_str in ("localhost", "testclient"):
        return True
    try:
        addr = ipaddress.ip_address(ip_str)
        return addr.is_loopback
    except ValueError:
        return False


def is_ip_private_lan(ip_str: Optional[str]) -> bool:
    if not ip_str:
        return False
    if is_ip_loopback(ip_str):
        return True
    try:
        addr = ipaddress.ip_address(ip_str)
        return addr.is_private and not addr.is_link_local and not addr.is_unspecified
    except ValueError:
        return False


def detect_platform_from_host(host: str) -> Optional[PlatformName]:
    h = host.lower().strip(".")
    if h in SUPPORTED_DOMAIN_MAP:
        return SUPPORTED_DOMAIN_MAP[h]
    for domain, platform in SUPPORTED_DOMAIN_MAP.items():
        if h.endswith(f".{domain}"):
            return platform
    return None


def validate_media_url(raw_url: str, resolve_dns: bool = True) -> Tuple[str, PlatformName]:
    """Validate URL against SSRF, malicious schemes, and unsupported platforms."""
    if not raw_url or not isinstance(raw_url, str):
        raise SecurityError("URL must be a non-empty string.")

    url = raw_url.strip()
    if len(url) > 2048:
        raise SecurityError("URL exceeds maximum allowed length (2048 characters).")

    if any(ord(ch) < 32 or ord(ch) == 127 for ch in url):
        raise SecurityError("URL contains illegal control characters.")

    parsed = urlparse(url)
    if parsed.scheme.lower() not in ("http", "https"):
        raise SecurityError("Only http:// and https:// URLs are allowed.")

    if parsed.username or parsed.password:
        raise SecurityError("URLs containing embedded credentials are not allowed.")

    hostname = (parsed.hostname or "").lower().strip(".")
    if not hostname:
        raise SecurityError("URL is missing a valid hostname.")

    # Block raw IPs and local/internal names unconditionally for SSRF protection
    if hostname in ("localhost", "localhost.localdomain") or hostname.endswith(
        (".local", ".internal", ".localhost", ".lan", ".home")
    ):
        raise SecurityError("Local or internal hostnames are blocked for security (SSRF protection).")

    try:
        ipaddress.ip_address(hostname)
        raise SecurityError("Direct IP address URLs are blocked for security (SSRF protection).")
    except ValueError:
        pass

    platform = detect_platform_from_host(hostname)
    if not platform:
        raise SecurityError(
            "Unsupported platform. KHOIHUB STREAM currently supports YouTube, Facebook, and TikTok URLs."
        )

    if resolve_dns:
        try:
            infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
            for info in infos:
                ip_addr = info[4][0]
                if not is_ip_public(ip_addr):
                    raise SecurityError(
                        "Resolved target IP is private or loopback (SSRF protection)."
                    )
        except SecurityError:
            raise
        except socket.gaierror:
            # Allow extractor to report clear network/DNS error if offline or transient DNS issue
            pass

    return url, platform


def safe_resolve_under(base_dir: Path, relative_or_child: Path | str) -> Path:
    """Resolve a path and enforce that it stays strictly within base_dir."""
    base_resolved = base_dir.resolve()
    raw_str = str(relative_or_child)
    if "\x00" in raw_str:
        raise SecurityError("Null byte detected in path.")
    if raw_str.startswith("\\\\") or raw_str.startswith("//"):
        raise SecurityError("UNC network paths are not permitted.")

    candidate = Path(relative_or_child)
    if not candidate.is_absolute():
        candidate = base_resolved / candidate

    resolved = candidate.resolve()
    try:
        resolved.relative_to(base_resolved)
    except ValueError as exc:
        raise SecurityError("Path traversal outside allowed directory is blocked.") from exc

    return resolved


def sanitize_windows_filename(name: str, max_length: int = 120, default: str = "khoihub_video") -> str:
    """Produce a safe, cross-platform Windows filename stem (without extension)."""
    if not name:
        return default
    cleaned = ILLEGAL_FILENAME_CHARS.sub(" ", name)
    cleaned = MULTISPACE_RE.sub(" ", cleaned).strip(" .")
    if not cleaned:
        cleaned = default

    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length].rstrip(" .")

    if cleaned.upper() in WINDOWS_RESERVED_NAMES:
        cleaned = f"_{cleaned}"

    return cleaned or default


def hash_secret(secret: str, salt_hex: Optional[str] = None) -> str:
    """Hash a LAN access password/token with PBKDF2-HMAC-SHA256."""
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", secret.encode("utf-8"), salt, 120_000)
    return f"pbkdf2_sha256${salt.hex()}${digest.hex()}"


def verify_secret(secret: str, stored_hash: str) -> bool:
    if not secret or not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
        return False
    _, salt_hex, expected_hex = parts
    try:
        recomputed = hash_secret(secret, salt_hex=salt_hex)
        return hmac.compare_digest(recomputed, stored_hash)
    except Exception:
        return False


def generate_access_token(length_bytes: int = 18) -> str:
    return secrets.token_urlsafe(length_bytes)


def derive_session_cookie_value(stored_hash: str) -> str:
    """Derive an HMAC session value bound to the current stored credential hash."""
    key = stored_hash.encode("utf-8")
    msg = b"khoihub-lan-session-v1"
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def verify_session_cookie_value(cookie_val: str, stored_hash: str) -> bool:
    if not cookie_val or not stored_hash:
        return False
    expected = derive_session_cookie_value(stored_hash)
    return hmac.compare_digest(cookie_val, expected)


def create_signed_ticket(stored_hash: str, purpose: str, ttl_seconds: int = 300) -> str:
    """
    Create a short-lived HMAC-signed ticket scoped to a single purpose (e.g. 'sse' or 'file:<job_id>').
    Allows cross-origin EventSource and mobile <a download> without putting master secrets in URLs.
    """
    import time

    exp = int(time.time()) + max(30, min(ttl_seconds, 1800))
    payload = f"{purpose}:{exp}"
    sig = hmac.new(stored_hash.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return f"{exp}.{sig}"


def verify_signed_ticket(ticket: str, stored_hash: str, expected_purpose: str) -> bool:
    import time

    if not ticket or not stored_hash or "." not in ticket:
        return False
    parts = ticket.split(".", 1)
    if len(parts) != 2:
        return False
    exp_str, sig = parts
    try:
        exp = int(exp_str)
    except ValueError:
        return False
    if exp < int(time.time()):
        return False
    payload = f"{expected_purpose}:{exp}"
    expected_sig = hmac.new(stored_hash.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return hmac.compare_digest(sig, expected_sig)


def validate_download_directory(path_str: str) -> Path:
    """Ensure user-chosen download directory is an absolute local path without traversal tricks."""
    if not path_str or "\x00" in path_str:
        raise SecurityError("Invalid download directory path.")
    if path_str.startswith("\\\\") or path_str.startswith("//"):
        raise SecurityError("UNC network paths are not allowed as download directories.")
    p = Path(path_str).expanduser().resolve()
    if not p.is_absolute():
        raise SecurityError("Download directory must be an absolute path.")
    # Prevent pointing directly to system directories
    lowered = str(p).lower()
    blocked_prefixes = (
        r"c:\windows",
        r"c:\program files",
        r"c:\program files (x86)",
        r"c:\programdata",
    )
    if any(lowered == bp or lowered.startswith(bp + os.sep) for bp in blocked_prefixes):
        raise SecurityError("System directories cannot be used as the download directory.")
    return p
