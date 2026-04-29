# Trip Logs — ELD Route Planner

A full-stack web app that takes a property-carrying CMV trip (current → pickup → dropoff,
plus current 70-hour cycle usage) and produces:

- An interactive route on a free OpenStreetMap, with markers for pickup, dropoff,
  fuel stops, 30-minute breaks, and 10-hour rests.
- One **Driver's Daily Log** sheet per calendar day of the trip, drawn as SVG, with
  the four-row 24-hour status grid required by 49 CFR § 395.

The HOS planner enforces the limits described in FMCSA's *Interstate Truck Driver's
Guide to Hours of Service* (April 2022): 11-hour driving limit, 14-hour driving
window, 30-minute rest break after 8 cumulative driving hours, 10 consecutive hours
off-duty between shifts, 70-hour/8-day on-duty limit (with 34-hour restart fallback).

## Stack

| Layer    | Tech                                                         |
| -------- | ------------------------------------------------------------ |
| Backend  | Django 6 + Django REST Framework, Python 3.12+               |
| Frontend | React 19 + Vite, react-router, react-leaflet                 |
| Map      | OpenStreetMap tiles (free), OSRM public API for routing      |
| Geocoding| Nominatim public API (free)                                  |
| DB       | SQLite (no persistent state needed — planner is stateless)   |

## Folder layout

```
Trip-Logs/
├── backend/                Django project
│   ├── trip_logs/          settings + root urls
│   ├── trips/              app: services + views + urls
│   │   └── services/       geocoding · routing · hos_planner
│   └── requirements.txt
├── frontend/               Vite + React app
│   └── src/
│       ├── pages/          Home, Results
│       ├── components/     RouteMap, TripSummary, EldLog, EldLogList
│       └── api.js
└── README.md
```

## Running locally

### 1. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env             # edit if needed
python manage.py migrate
python manage.py runserver
```

Backend listens on `http://localhost:8000`.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend listens on `http://localhost:5173` and proxies `/api/*` to the Django
backend. Open the URL, fill in the form (or click an example), and submit.

## API

### `POST /api/plan-trip/`

Request body:

```json
{
  "current_location": "Atlanta, GA",
  "pickup_location": "Dallas, TX",
  "dropoff_location": "Denver, CO",
  "current_cycle_used_hours": 12,
  "start_datetime": "2026-04-29T14:00:00Z",   // optional, defaults to now
  "average_speed_mph": 55                      // optional, default 55
}
```

You can also pass coordinates directly: `"33.749, -84.388"`.

Response (truncated):

```json
{
  "places": {
    "current":  { "lat": 33.75, "lon": -84.39, "display_name": "Atlanta, …" },
    "pickup":   { "lat": 32.78, "lon": -96.80, "display_name": "Dallas, …"  },
    "dropoff":  { "lat": 39.74, "lon": -104.99, "display_name": "Denver, …" }
  },
  "route": {
    "coordinates": [[lat, lon], …],
    "distance_miles": 1577.9,
    "duration_hours": 24.7,
    "leg_distances_miles": [780.6, 797.3]
  },
  "summary": {
    "total_distance_miles": 1577.9,
    "total_driving_hours": 28.69,
    "total_on_duty_hours": 31.19,
    "total_off_duty_hours": 20.5,
    "fuel_stops": 1,
    "rest_breaks": 2,
    "days": 3,
    "cycle_used_at_start": 12.0,
    "cycle_used_at_end": 43.19
  },
  "stops":   [ { "kind": "fuel|rest|break|pickup|dropoff", "lat": …, "lon": …, "miles_from_start": …, "duration_hours": …, … } ],
  "segments":[ { "start": …, "end": …, "status": "OFF|SB|D|ON", "note": … } ],
  "daily_logs": [
    {
      "date": "2026-04-29",
      "entries": [ { "status":"D", "start_hour":14.45, "end_hour":22.45, "note":"Driving to pickup" }, … ],
      "totals":  { "driving":9.0, "on_duty_not_driving":0.0, "sleeper_berth":0.0, "off_duty":15.0 },
      "total_miles": 497,
      "remarks": [ {"hour":14.45, "label":"Atlanta"}, … ]
    }
  ]
}
```

### `GET /`

Health check — returns `{"status":"ok"}`.

## HOS logic (where to look)

[`backend/trips/services/hos_planner.py`](backend/trips/services/hos_planner.py)
contains a single `HOSPlanner` class that walks the trip in driving stints, breaking
to take the appropriate rest/break/fuel stop whenever any limit is reached:

| Limit                              | Action when hit                          |
| ---------------------------------- | ---------------------------------------- |
| 11h driving in current shift       | 10-hour rest (sleeper berth)             |
| 14h elapsed in current shift       | 10-hour rest                             |
| 8h cumulative driving since break  | 30-minute off-duty break                 |
| 1,000 miles since last fuel        | 30-minute fuel stop (on-duty not driving)|
| 70h on-duty in last 8 days         | 34-hour restart                          |
| Pickup / dropoff                   | 1 hour on-duty (not driving)             |

The output `segments` list is then split at midnight by `build_daily_logs(...)` to
produce per-day grids the React `EldLog.jsx` component renders as SVG.

## Assumptions

Per the project spec:

- Property-carrying driver, 70 hr / 8 day cycle, no adverse driving conditions.
- Average cruising speed = 55 mph (configurable per request).
- 1 hour of on-duty time for pickup, 1 hour for dropoff.
- Fuel at least once every 1,000 miles (modeled as a 30-minute on-duty stop).
- The 30-minute mandatory break is satisfied by any non-driving period ≥ 30 min,
  so a fuel stop or pickup/dropoff resets the break counter.
- Start time defaults to the moment the trip is planned (UTC).

## Limits / known constraints

- Free OSRM and Nominatim are best-effort public services. For production you'd
  swap in a paid Mapbox / Google routing key.
- The planner treats the 70-hour cycle as a single counter (not a true rolling
  8-day calendar). For trips spanning under 8 days this is equivalent.
- Sleeper-berth split-rest pairing (the 7+3 / 7+2 provision in § 395.1(g)) is
  not modeled — the planner uses straight 10-hour rests.
