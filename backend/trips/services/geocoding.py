"""
Geocoding via OpenStreetMap Nominatim (free, fair-use).
"""

import re
from dataclasses import dataclass
from typing import Optional

import requests
from django.conf import settings

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"


@dataclass
class GeocodeResult:
    query: str
    lat: float
    lon: float
    display_name: str


_LATLON_RE = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$")


def geocode(query: str) -> GeocodeResult:
    """Resolve a free-text address (or 'lat,lon' pair) to coordinates."""
    if not query or not query.strip():
        raise ValueError("Empty location")

    # Allow direct "lat,lon" input — skip the network call.
    m = _LATLON_RE.match(query)
    if m:
        lat = float(m.group(1))
        lon = float(m.group(2))
        return GeocodeResult(query=query, lat=lat, lon=lon, display_name=query.strip())

    headers = {"User-Agent": settings.APP_USER_AGENT, "Accept-Language": "en"}
    params = {"q": query, "format": "json", "limit": 1, "addressdetails": 0}
    try:
        resp = requests.get(NOMINATIM_URL, params=params, headers=headers, timeout=10)
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as e:
        raise RuntimeError(f"Geocoding failed for {query!r}: {e}") from e

    if not data:
        raise ValueError(f"Could not find a location matching {query!r}")

    top = data[0]
    return GeocodeResult(
        query=query,
        lat=float(top["lat"]),
        lon=float(top["lon"]),
        display_name=top.get("display_name", query),
    )


def suggest(query: str, limit: int = 5) -> list[GeocodeResult]:
    """Return up to `limit` location suggestions for autocomplete."""
    q = query.strip()
    if not q or len(q) < 2:
        return []
    headers = {"User-Agent": settings.APP_USER_AGENT, "Accept-Language": "en"}
    params = {"q": q, "format": "json", "limit": limit, "addressdetails": 0}
    try:
        resp = requests.get(NOMINATIM_URL, params=params, headers=headers, timeout=10)
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException:
        return []
    return [
        GeocodeResult(
            query=q,
            lat=float(r["lat"]),
            lon=float(r["lon"]),
            display_name=r.get("display_name", q),
        )
        for r in data
    ]
