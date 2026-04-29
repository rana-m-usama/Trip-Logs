"""
Routing via the public OSRM demo server (free, fair-use).
Returns route geometry + cumulative-distance index for interpolating waypoints.
"""

import bisect
from dataclasses import dataclass
from typing import List, Tuple

import requests
from django.conf import settings

OSRM_URL = "https://router.project-osrm.org/route/v1/driving/"

METERS_PER_MILE = 1609.344


@dataclass
class Route:
    # geometry: list of [lon, lat] points along the road
    coords: List[List[float]]
    # cumulative distance in meters at each coord (same length as coords)
    cum_meters: List[float]
    distance_meters: float
    duration_seconds: float
    legs: List[dict]

    @property
    def distance_miles(self) -> float:
        return self.distance_meters / METERS_PER_MILE

    @property
    def duration_hours(self) -> float:
        return self.duration_seconds / 3600.0

    def point_at_miles(self, miles_from_start: float) -> List[float]:
        """Linearly interpolate a point along the route at the given mileage."""
        target_m = max(0.0, miles_from_start * METERS_PER_MILE)
        if target_m <= 0:
            return list(self.coords[0])
        if target_m >= self.cum_meters[-1]:
            return list(self.coords[-1])
        i = bisect.bisect_left(self.cum_meters, target_m)
        d0, d1 = self.cum_meters[i - 1], self.cum_meters[i]
        c0, c1 = self.coords[i - 1], self.coords[i]
        if d1 == d0:
            return list(c1)
        t = (target_m - d0) / (d1 - d0)
        return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t]


def get_route(waypoints: List[Tuple[float, float]]) -> Route:
    """waypoints: [(lat, lon), ...]"""
    if len(waypoints) < 2:
        raise ValueError("Need at least two waypoints")
    coords_param = ";".join(f"{lon},{lat}" for lat, lon in waypoints)
    params = {"overview": "full", "geometries": "geojson", "steps": "false"}
    headers = {"User-Agent": settings.APP_USER_AGENT}
    try:
        resp = requests.get(OSRM_URL + coords_param, params=params, headers=headers, timeout=20)
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as e:
        raise RuntimeError(f"Routing service failed: {e}") from e

    if data.get("code") != "Ok" or not data.get("routes"):
        raise ValueError(f"Could not compute a route: {data.get('message', data.get('code'))}")

    route = data["routes"][0]
    coords = route["geometry"]["coordinates"]
    cum = _cumulative_meters(coords)
    return Route(
        coords=coords,
        cum_meters=cum,
        distance_meters=float(route["distance"]),
        duration_seconds=float(route["duration"]),
        legs=route.get("legs", []),
    )


def _cumulative_meters(coords: List[List[float]]) -> List[float]:
    cum = [0.0]
    for i in range(1, len(coords)):
        d = _haversine_m(coords[i - 1], coords[i])
        cum.append(cum[-1] + d)
    return cum


def _haversine_m(a: List[float], b: List[float]) -> float:
    """a, b are [lon, lat]."""
    from math import asin, cos, radians, sin, sqrt

    lon1, lat1 = a
    lon2, lat2 = b
    R = 6371000.0
    rlat1 = radians(lat1)
    rlat2 = radians(lat2)
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    h = sin(dlat / 2) ** 2 + cos(rlat1) * cos(rlat2) * sin(dlon / 2) ** 2
    return 2 * R * asin(sqrt(h))
