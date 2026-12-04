from __future__ import annotations

import logging
from pathlib import Path
import pytest

from app.core.logging import SecretRedactionFilter
from app.core.security import (
    SecurityError,
    derive_session_cookie_value,
    hash_secret,
    is_ip_private_lan,
    is_ip_public,
    safe_resolve_under,
    sanitize_windows_filename,
    validate_download_directory,
    validate_media_url,
    verify_secret,
    verify_session_cookie_value,
)


def test_ssrf_blocks_local_private_and_bad_schemes():
    blocked_urls = [
        "http://127.0.0.1:8000/api/v1/health",
        "http://localhost:3000/stream",
        "http://192.168.1.6:8000/",
        "http://169.254.169.254/latest/meta-data/",
        "http://internal.local/video",
        "file:///C:/Windows/System32/drivers/etc/hosts",
        "ftp://youtube.com/watch?v=123",
        "https://user:pass@youtube.com/watch?v=123",
        "https://evil-domain.example/video.mp4",
        "javascript:alert(1)",
        "https://youtube.com/watch?v=123\r\nInjected: header",
    ]
    for url in blocked_urls:
        with pytest.raises(SecurityError):
            validate_media_url(url, resolve_dns=False)


def test_supported_platforms_accepted():
    url, plat = validate_media_url("https://youtu.be/X5BWHRQcDkA", resolve_dns=False)
    assert plat == "youtube"
    assert url.startswith("https://")

    _, plat2 = validate_media_url("https://www.facebook.com/watch/?v=12345", resolve_dns=False)
    assert plat2 == "facebook"

    _, plat3 = validate_media_url("https://www.tiktok.com/@creator/video/123456", resolve_dns=False)
    assert plat3 == "tiktok"


def test_path_traversal_and_unc_blocked(tmp_path: Path):
    base = tmp_path / "downloads"
    base.mkdir()
    safe_file = base / "clip.mkv"
    safe_file.write_bytes(b"ok")

    assert safe_resolve_under(base, "clip.mkv") == safe_file.resolve()

    with pytest.raises(SecurityError):
        safe_resolve_under(base, "../secret.txt")
    with pytest.raises(SecurityError):
        safe_resolve_under(base, r"\\192.168.1.5\share\file.mkv")
    with pytest.raises(SecurityError):
        safe_resolve_under(base, "bad\x00name.mkv")


def test_windows_filename_sanitization():
    assert sanitize_windows_filename('My <4K> Video: "Test"? / \\ * |') == "My 4K Video Test"
    assert sanitize_windows_filename("CON") == "_CON"
    assert sanitize_windows_filename("nul") == "_nul"
    assert sanitize_windows_filename("   ...  ") == "khoihub_video"
    long_name = "a" * 300
    assert len(sanitize_windows_filename(long_name, max_length=100)) == 100


def test_download_directory_rejects_system_dirs():
    with pytest.raises(SecurityError):
        validate_download_directory(r"C:\Windows\System32")
    with pytest.raises(SecurityError):
        validate_download_directory(r"\\fileserver\downloads")


def test_secret_hashing_and_cookie_hmac():
    hashed = hash_secret("SuperSecretLAN!2026")
    assert hashed.startswith("pbkdf2_sha256$")
    assert verify_secret("SuperSecretLAN!2026", hashed) is True
    assert verify_secret("WrongPassword", hashed) is False

    cookie = derive_session_cookie_value(hashed)
    assert verify_session_cookie_value(cookie, hashed) is True
    assert verify_session_cookie_value("forged", hashed) is False


def test_log_redaction_filter():
    flt = SecretRedactionFilter()
    rec = logging.LogRecord(
        name="khoihub",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Authorization: Bearer my-secret-token-123 password=hunter2 token=abc999",
        args=(),
        exc_info=None,
    )
    assert flt.filter(rec) is True
    assert "my-secret-token-123" not in rec.msg
    assert "hunter2" not in rec.msg
    assert "abc999" not in rec.msg
    assert "[REDACTED]" in rec.msg


def test_ip_classification():
    assert is_ip_private_lan("192.168.1.6") is True
    assert is_ip_private_lan("10.0.0.5") is True
    assert is_ip_private_lan("8.8.8.8") is False
    assert is_ip_public("8.8.8.8") is True
    assert is_ip_public("192.168.1.6") is False
