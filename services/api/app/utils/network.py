from __future__ import annotations

import ipaddress
import socket
from typing import List


def get_lan_ipv4_addresses() -> List[str]:
    """Detect active private LAN IPv4 addresses on this Windows host."""
    addresses: list[str] = []

    # Primary outbound interface IP (no packets actually sent on UDP connect)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(0.5)
            s.connect(("8.8.8.8", 80))
            primary_ip = s.getsockname()[0]
            if _is_usable_lan_ip(primary_ip):
                addresses.append(primary_ip)
    except OSError:
        pass

    # Fallback: enumerate host addresses
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip_str = info[4][0]
            if _is_usable_lan_ip(ip_str) and ip_str not in addresses:
                addresses.append(ip_str)
    except OSError:
        pass

    return addresses


def _is_usable_lan_ip(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
        return addr.is_private and not addr.is_loopback and not addr.is_link_local
    except ValueError:
        return False
