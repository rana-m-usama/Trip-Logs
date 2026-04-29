"""
POST /api/plan-trip/   — geocode → route → simulate HOS → return everything.
"""

from datetime import datetime, timezone

from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .serializers import PlanTripSerializer
from .services.geocoding import geocode, suggest
from .services.routing import get_route
from .services.hos_planner import (
    HOSPlanner,
    build_daily_logs,
    extract_route_stops,
    serialize_segments,
)


@api_view(["GET"])
def geocode_suggest(request):
    q = request.query_params.get("q", "").strip()
    if not q:
        return Response({"results": []})
    results = suggest(q, limit=5)
    return Response({
        "results": [
            {"label": r.display_name, "lat": r.lat, "lon": r.lon}
            for r in results
        ]
    })


@api_view(["POST"])
def plan_trip(request):
    serializer = PlanTripSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data

    # 1. Geocode the three places.
    try:
        cur = geocode(data["current_location"])
        pick = geocode(data["pickup_location"])
        drop = geocode(data["dropoff_location"])
    except (ValueError, RuntimeError) as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # 2. Get the road route (current → pickup → dropoff).
    try:
        route = get_route([(cur.lat, cur.lon), (pick.lat, pick.lon), (drop.lat, drop.lon)])
    except (ValueError, RuntimeError) as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # OSRM returns per-leg distances; use them so HOS mileage matches the map.
    if len(route.legs) >= 2:
        d1_mi = route.legs[0]["distance"] / 1609.344
        d2_mi = route.legs[1]["distance"] / 1609.344
    else:
        d1_mi = route.distance_miles / 2
        d2_mi = route.distance_miles / 2

    # 3. Simulate HOS.
    start_dt = data.get("start_datetime") or datetime.now(timezone.utc)
    planner = HOSPlanner(
        distance_to_pickup_mi=d1_mi,
        distance_pickup_to_dropoff_mi=d2_mi,
        cycle_used_hrs=data["current_cycle_used_hours"],
        start_dt=start_dt,
        avg_speed=data.get("average_speed_mph", 55.0),
        pickup_label=pick.display_name.split(",")[0],
        dropoff_label=drop.display_name.split(",")[0],
    )
    plan = planner.plan()

    # 4. Position each "stop" along the route geometry for the map.
    stops = extract_route_stops(plan)
    for s in stops:
        if s["kind"] == "pickup":
            s["lat"], s["lon"] = pick.lat, pick.lon
        elif s["kind"] == "dropoff":
            s["lat"], s["lon"] = drop.lat, drop.lon
        else:
            lon, lat = route.point_at_miles(s["miles_from_start"])
            s["lat"], s["lon"] = lat, lon

    # 5. Build daily ELD logs.
    daily_logs = build_daily_logs(plan)

    return Response({
        "places": {
            "current": _place_dict(cur),
            "pickup": _place_dict(pick),
            "dropoff": _place_dict(drop),
        },
        "route": {
            # GeoJSON is [lon, lat]; Leaflet wants [lat, lon] — convert here.
            "coordinates": [[lat, lon] for lon, lat in route.coords],
            "distance_miles": round(route.distance_miles, 1),
            "duration_hours": round(route.duration_hours, 2),
            "leg_distances_miles": [round(d1_mi, 1), round(d2_mi, 1)],
        },
        "summary": {
            "total_distance_miles": round(plan.total_distance_miles, 1),
            "total_driving_hours": round(plan.total_driving_hours, 2),
            "total_on_duty_hours": round(plan.total_on_duty_hours, 2),
            "total_off_duty_hours": round(plan.total_off_duty_hours, 2),
            "fuel_stops": plan.fuel_stops,
            "rest_breaks": plan.rest_breaks,
            "days": len(daily_logs),
            "cycle_used_at_start": data["current_cycle_used_hours"],
            "cycle_used_at_end": round(planner.cycle_used, 2),
        },
        "stops": stops,
        "segments": serialize_segments(plan.segments),
        "daily_logs": daily_logs,
    })


def _place_dict(g) -> dict:
    return {"query": g.query, "lat": g.lat, "lon": g.lon, "display_name": g.display_name}
