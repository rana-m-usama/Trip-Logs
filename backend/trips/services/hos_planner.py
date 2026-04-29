"""
Hours-of-Service planner for property-carrying CMV drivers (49 CFR Part 395).

Implements the limits described in FMCSA's Interstate Truck Driver's Guide to
Hours of Service (April 2022):

  * 11-hour driving limit per shift
  * 14-hour on-duty driving window per shift
  * 30-minute off-driving break required after 8 cumulative hours of driving
  * 10 consecutive hours off duty between shifts
  * 70-hour / 8-day on-duty limit (with optional 34-hour restart)

Trip assumptions (per project spec):
  * Property-carrying driver, 70hr/8day, no adverse conditions
  * 1 hour on-duty for pickup, 1 hour on-duty for dropoff
  * Fuel stop (30 min on-duty) at least every 1,000 miles
  * Average 55 mph cruising speed (configurable)
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from datetime import datetime, timedelta, time
from typing import List, Optional

# Duty status codes (matches the four ELD log rows)
OFF = "OFF"      # Off Duty
SB = "SB"        # Sleeper Berth
DRIVING = "D"    # Driving
ON_DUTY = "ON"   # On Duty (Not Driving)

# Limits
MAX_DAILY_DRIVING_HRS = 11.0
MAX_DRIVING_WINDOW_HRS = 14.0
MAX_DRIVING_BEFORE_BREAK_HRS = 8.0
MIN_BREAK_HRS = 0.5
MIN_REST_HRS = 10.0
RESTART_HRS = 34.0
WEEKLY_LIMIT_HRS = 70.0

# Trip mechanics
DEFAULT_AVG_SPEED_MPH = 55.0
FUEL_INTERVAL_MILES = 1000.0
FUEL_STOP_HRS = 0.5
PICKUP_HRS = 1.0
DROPOFF_HRS = 1.0

EPS = 1e-6


@dataclass
class Segment:
    start: datetime
    end: datetime
    status: str
    note: str = ""
    miles: float = 0.0
    location: Optional[str] = None
    miles_from_start: float = 0.0  # cumulative trip-driven miles at end of segment

    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600.0


@dataclass
class TripPlan:
    segments: List[Segment]
    total_distance_miles: float
    total_driving_hours: float
    total_on_duty_hours: float
    total_off_duty_hours: float
    fuel_stops: int
    rest_breaks: int


class HOSPlanner:
    """Stateful simulation that walks through a trip respecting FMCSA limits."""

    def __init__(
        self,
        distance_to_pickup_mi: float,
        distance_pickup_to_dropoff_mi: float,
        cycle_used_hrs: float,
        start_dt: datetime,
        avg_speed: float = DEFAULT_AVG_SPEED_MPH,
        pickup_label: str = "Pickup",
        dropoff_label: str = "Dropoff",
    ):
        self.d1 = max(0.0, float(distance_to_pickup_mi))
        self.d2 = max(0.0, float(distance_pickup_to_dropoff_mi))
        self.avg_speed = float(avg_speed)
        self.cycle_used = max(0.0, float(cycle_used_hrs))
        self.time = start_dt
        self.pickup_label = pickup_label
        self.dropoff_label = dropoff_label

        self.segments: List[Segment] = []

        # Per-shift trackers (reset after a 10-hour rest)
        self.daily_driving = 0.0
        self.shift_start: Optional[datetime] = None
        self.driving_since_break = 0.0

        # Cumulative trackers
        self.miles_since_fuel = 0.0
        self.total_miles = 0.0
        self.fuel_stop_count = 0
        self.rest_break_count = 0

    # ── helpers ──────────────────────────────────────────────────────────
    def _shift_elapsed(self) -> float:
        if self.shift_start is None:
            return 0.0
        return (self.time - self.shift_start).total_seconds() / 3600.0

    def _start_shift_if_needed(self):
        if self.shift_start is None:
            self.shift_start = self.time

    def _add(self, hours: float, status: str, note: str, miles: float = 0.0, location: Optional[str] = None):
        if hours <= EPS:
            return
        end = self.time + timedelta(hours=hours)
        self.total_miles += miles
        self.segments.append(
            Segment(
                start=self.time,
                end=end,
                status=status,
                note=note,
                miles=miles,
                location=location,
                miles_from_start=self.total_miles,
            )
        )
        self.time = end

    # ── rest / break primitives ──────────────────────────────────────────
    def _take_10h_rest(self):
        self._add(MIN_REST_HRS, SB, "10-hour off-duty rest (sleeper berth)")
        self.daily_driving = 0.0
        self.driving_since_break = 0.0
        self.shift_start = None
        self.rest_break_count += 1

    def _take_34h_restart(self):
        self._add(RESTART_HRS, OFF, "34-hour restart (resets 70-hour cycle)")
        self.daily_driving = 0.0
        self.driving_since_break = 0.0
        self.shift_start = None
        self.cycle_used = 0.0

    def _take_30min_break(self):
        self._add(MIN_BREAK_HRS, OFF, "30-minute off-duty break")
        self.driving_since_break = 0.0

    def _fuel_stop(self):
        self._add(FUEL_STOP_HRS, ON_DUTY, "Fuel stop")
        self.driving_since_break = 0.0  # ≥30 min non-driving satisfies the break
        self.miles_since_fuel = 0.0
        self.fuel_stop_count += 1
        self.cycle_used += FUEL_STOP_HRS

    # ── on-duty (loading/unloading) ──────────────────────────────────────
    def _on_duty_activity(self, hours: float, note: str, location: Optional[str] = None):
        self._start_shift_if_needed()
        # If the activity won't fit in the remaining 14-hour window, rest first.
        if self._shift_elapsed() + hours > MAX_DRIVING_WINDOW_HRS + EPS:
            self._take_10h_rest()
        if self.cycle_used + hours > WEEKLY_LIMIT_HRS + EPS:
            self._take_34h_restart()
        self._start_shift_if_needed()
        self._add(hours, ON_DUTY, note, location=location)
        self.driving_since_break = 0.0
        self.cycle_used += hours

    # ── core driving loop ────────────────────────────────────────────────
    def _drive(self, miles_remaining: float, label: str, end_location: Optional[str] = None):
        while miles_remaining > EPS:
            self._start_shift_if_needed()

            # Hard stops first (in priority order):
            if self.cycle_used >= WEEKLY_LIMIT_HRS - EPS:
                self._take_34h_restart()
                continue
            if self.daily_driving >= MAX_DAILY_DRIVING_HRS - EPS:
                self._take_10h_rest()
                continue
            if self._shift_elapsed() >= MAX_DRIVING_WINDOW_HRS - EPS:
                self._take_10h_rest()
                continue
            if self.driving_since_break >= MAX_DRIVING_BEFORE_BREAK_HRS - EPS:
                self._take_30min_break()
                continue
            if self.miles_since_fuel >= FUEL_INTERVAL_MILES - EPS:
                self._fuel_stop()
                continue

            # How long can this driving stint last?
            h_daily = MAX_DAILY_DRIVING_HRS - self.daily_driving
            h_window = MAX_DRIVING_WINDOW_HRS - self._shift_elapsed()
            h_break = MAX_DRIVING_BEFORE_BREAK_HRS - self.driving_since_break
            h_cycle = WEEKLY_LIMIT_HRS - self.cycle_used
            h_fuel = max(0.0, (FUEL_INTERVAL_MILES - self.miles_since_fuel) / self.avg_speed)
            h_trip = miles_remaining / self.avg_speed

            stint_hrs = min(h_daily, h_window, h_break, h_cycle, h_fuel, h_trip)
            if stint_hrs <= EPS:
                # Shouldn't happen — guard against infinite loop.
                self._take_10h_rest()
                continue

            stint_miles = stint_hrs * self.avg_speed
            # Pin location to the leg's destination only on the final stint.
            arrived = stint_miles >= miles_remaining - 0.01
            loc = end_location if arrived else None

            self._add(stint_hrs, DRIVING, label, miles=stint_miles, location=loc)
            self.daily_driving += stint_hrs
            self.driving_since_break += stint_hrs
            self.cycle_used += stint_hrs
            self.miles_since_fuel += stint_miles
            miles_remaining -= stint_miles

    # ── public API ───────────────────────────────────────────────────────
    def plan(self) -> TripPlan:
        self._drive(self.d1, "Driving to pickup", end_location=self.pickup_label)
        self._on_duty_activity(PICKUP_HRS, "Pickup (loading)", location=self.pickup_label)
        self._drive(self.d2, "Driving to dropoff", end_location=self.dropoff_label)
        self._on_duty_activity(DROPOFF_HRS, "Dropoff (unloading)", location=self.dropoff_label)
        return self._build_result()

    def _build_result(self) -> TripPlan:
        total_drive = sum(s.hours() for s in self.segments if s.status == DRIVING)
        total_on_not_driving = sum(s.hours() for s in self.segments if s.status == ON_DUTY)
        total_off = sum(s.hours() for s in self.segments if s.status in (OFF, SB))
        return TripPlan(
            segments=self.segments,
            total_distance_miles=self.total_miles,
            total_driving_hours=total_drive,
            total_on_duty_hours=total_drive + total_on_not_driving,
            total_off_duty_hours=total_off,
            fuel_stops=self.fuel_stop_count,
            rest_breaks=self.rest_break_count,
        )


# ─────────────────────────────────────────────────────────────────────────
# Daily-log builder: split segments at midnight and group per calendar day.
# Each day produces a list of {status, start_hour, end_hour} entries that
# the React SVG renderer turns into the four-row ELD grid.
# ─────────────────────────────────────────────────────────────────────────

def build_daily_logs(plan: TripPlan) -> List[dict]:
    """Return a list of per-day log dicts ready for JSON serialization."""
    if not plan.segments:
        return []

    # Split any segment spanning midnight into per-day pieces.
    pieces: List[Segment] = []
    for seg in plan.segments:
        s = seg.start
        while s.date() != seg.end.date():
            day_end = datetime.combine(s.date(), time(0, 0), tzinfo=s.tzinfo) + timedelta(days=1)
            pieces.append(Segment(
                start=s, end=day_end, status=seg.status, note=seg.note,
                miles=0.0, location=None,
            ))
            s = day_end
        if s < seg.end:
            pieces.append(Segment(
                start=s, end=seg.end, status=seg.status, note=seg.note,
                miles=0.0, location=seg.location,
            ))

    # Group by date.
    by_date: dict = {}
    for p in pieces:
        by_date.setdefault(p.start.date(), []).append(p)

    days = []
    sorted_dates = sorted(by_date.keys())
    start_date = sorted_dates[0]
    end_date = sorted_dates[-1]

    # Fill any all-off-duty dates between events too (rare for 1-2 day trips).
    cur = start_date
    while cur <= end_date:
        segs = by_date.get(cur, [])
        entries = []
        totals = {OFF: 0.0, SB: 0.0, DRIVING: 0.0, ON_DUTY: 0.0}
        miles = 0.0
        remarks = []

        # Pad an off-duty block from midnight if the first event doesn't start at 00:00.
        day_start = datetime.combine(cur, time(0, 0), tzinfo=segs[0].start.tzinfo if segs else None)
        if segs and segs[0].start > day_start:
            entries.append({
                "status": OFF,
                "start_hour": 0.0,
                "end_hour": _hour_of(segs[0].start),
                "note": "",
            })
            totals[OFF] += _hour_of(segs[0].start)

        for s in segs:
            sh = _hour_of(s.start)
            eh = _hour_of(s.end) if s.end.date() == cur else 24.0
            entries.append({
                "status": s.status,
                "start_hour": sh,
                "end_hour": eh,
                "note": s.note,
            })
            totals[s.status] = totals.get(s.status, 0.0) + (eh - sh)
            if s.location and s.location not in (r["label"] for r in remarks):
                remarks.append({"hour": sh, "label": s.location})

        # Pad to 24:00 if the last event doesn't reach midnight.
        last_end = entries[-1]["end_hour"] if entries else 0.0
        if last_end < 24.0:
            entries.append({
                "status": OFF,
                "start_hour": last_end,
                "end_hour": 24.0,
                "note": "",
            })
            totals[OFF] += 24.0 - last_end

        # Sum mileage driven on this date from the original (un-split) segments.
        for orig in plan.segments:
            if orig.status == DRIVING and orig.start.date() <= cur <= orig.end.date():
                # Approximate by clipping the segment's mileage proportionally.
                seg_hours = orig.hours()
                if seg_hours <= 0:
                    continue
                clip_start = max(orig.start, day_start)
                clip_end = min(orig.end, day_start + timedelta(days=1))
                clipped_hours = (clip_end - clip_start).total_seconds() / 3600.0
                if clipped_hours > 0:
                    miles += orig.miles * (clipped_hours / seg_hours)

        days.append({
            "date": cur.isoformat(),
            "entries": entries,
            "totals": {
                "off_duty": round(totals[OFF], 2),
                "sleeper_berth": round(totals[SB], 2),
                "driving": round(totals[DRIVING], 2),
                "on_duty_not_driving": round(totals[ON_DUTY], 2),
            },
            "total_miles": round(miles, 1),
            "remarks": remarks,
        })
        cur = cur + timedelta(days=1)

    return days


def _hour_of(dt: datetime) -> float:
    return dt.hour + dt.minute / 60.0 + dt.second / 3600.0


# ─────────────────────────────────────────────────────────────────────────
# Stop extraction: pull pickup/dropoff/fuel/rest events for the route map.
# ─────────────────────────────────────────────────────────────────────────

def extract_route_stops(plan: TripPlan) -> List[dict]:
    """Stop events in trip order with the cumulative trip-mile at which they occur."""
    stops = []
    for seg in plan.segments:
        kind = None
        label = seg.note
        if seg.status == ON_DUTY and "Fuel" in seg.note:
            kind = "fuel"
        elif seg.status == ON_DUTY and "Pickup" in seg.note:
            kind = "pickup"
        elif seg.status == ON_DUTY and "Dropoff" in seg.note:
            kind = "dropoff"
        elif seg.status == SB:
            kind = "rest"
        elif seg.status == OFF and "30-minute" in seg.note:
            kind = "break"
        elif seg.status == OFF and "34-hour" in seg.note:
            kind = "restart"
        else:
            continue

        stops.append({
            "kind": kind,
            "label": label,
            "start": seg.start.isoformat(),
            "end": seg.end.isoformat(),
            "duration_hours": round(seg.hours(), 2),
            # Use the cumulative miles at the moment the stop begins (== end of preceding driving).
            "miles_from_start": round(seg.miles_from_start, 1),
            "location": seg.location,
        })
    return stops


def serialize_segments(segments: List[Segment]) -> List[dict]:
    return [
        {
            "start": s.start.isoformat(),
            "end": s.end.isoformat(),
            "status": s.status,
            "note": s.note,
            "miles": round(s.miles, 1),
            "miles_from_start": round(s.miles_from_start, 1),
            "location": s.location,
            "hours": round(s.hours(), 3),
        }
        for s in segments
    ]
