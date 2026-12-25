# Step 3 | Offline routing and local API

From golden-hour-map in PowerShell, use Python 3.12. The existing .venv is ready locally. For a fresh installation run these commands first.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

To run the API and tests with the committed matrices, no road downloads are required.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/docs or use a second terminal.

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/meta
Invoke-RestMethod http://127.0.0.1:8000/api/facilities
$body = '{"mode":"capable","include_unverified":false,"added_bases":[],"upgraded_hospitals":[],"settings":{"call":5,"scene":15,"limit":60,"cut":0}}'
(Invoke-RestMethod http://127.0.0.1:8000/api/coverage -Method Post -ContentType application/json -Body $body).km_by_class
Invoke-RestMethod http://127.0.0.1:8000/api/recommend -Method Post -ContentType application/json -Body $body
```

Use candidate IDs from facilities. Any mode includes all hospitals and 17 baseline CHCs as destinations and has no upgrade options. Capable mode requires documented 24-hour emergency, CT and a neurosurgeon. The optimistic switch admits hospitals with missing evidence unless a field explicitly says no. A hypothetical upgrade supplies all three. Neither switch changes the source records. The recommendations use the requested scenario as baseline and independently try each remaining option. The secondary score sums minutes saved across previously routable samples. No equal-cost assumption.

Each coverage feature contains a LineString with its carriageway km, class, minutes and breakdown. Unreachable times are null. By default, 45 to 60 minutes inclusive is tight. For edited limits the tight threshold is the lesser of 45 minutes and 75% of the limit. The weather cut is a percentage, 0–40. Only the two drive legs scale. For nondefault road speeds the server reruns sparse Dijkstra on the compact network, caching three profiles. This lets the fastest path change. No network download is involved.

## Rebuilding from source

Stop the API before replacing files. The complete local raw files are ignored. To obtain fresh copies, run the first four commands. The latest extracts change over time. The bundled result uses 24 December 2026 for both regions.

```powershell
curl.exe -fL https://download.geofabrik.de/asia/india/eastern-zone-latest.osm.pbf -o data/raw/eastern.osm.pbf
curl.exe -fL https://download.geofabrik.de/asia/india/central-zone-latest.osm.pbf -o data/raw/central.osm.pbf
curl.exe -fL https://raw.githubusercontent.com/geohacker/india/master/district/india_district.geojson -o data/raw/district.json
curl.exe -fL https://github.com/yashveeeeeeer/india-geodata/releases/download/healthcare%2Ffacilities/INDIA_HEALTH_FACILITIES_NIC.geojson -o data/raw/nic.geojson
.\.venv\Scripts\python.exe -m pipeline.01_roads
.\.venv\Scripts\python.exe -m pipeline.02_points
.\.venv\Scripts\python.exe -m pipeline.03_times
```

The first module uses pyosmium for local OSM import. The second uses OSMnx for projected nearest-node matching on a NetworkX graph, Shapely and pyproj for metric clipping and linear referencing. It retains all graph components, splits traversable ways at intersections, snapped sites and sample midpoints, and preserves segment lengths and one-way direction. The third uses SciPy sparse directed Dijkstra from origins and on the transposed graph from destinations. T_hosp contains hospitals followed by baseline CHCs. The manifest lists this order under destinations. The API hospital_id can identify a CHC base in any mode. NumPy stores minutes in row order specified by manifest.json. Units are metres for the contracted graph and carriageway km for sampled stretches. points.geojson stores midpoints and corresponding segment paths.

## Interpretation and audit

- The preliminary Geohacker district outline is projected into UTM 45N. A 50 km buffer admits road vertices and out-of-district facilities. Buffer-crossing ways stop at the last included vertex. Check district boundary currency before public use.
- Sampling restarts at each qualifying way fragment, using the midpoint of each 500 m interval and the shorter final remainder. Lengths are summed by mapped way, including separate carriageways. Duplicate regional way IDs are removed. Links inherit parent speeds. Motorways without a configured class use other. Access and one-way tags are interpreted conservatively. Turn restrictions, conditional access, live speeds and dispatch availability are not modelled.
- All 17 baseline origins are assumed. Candidate inputs are additional NIC CHC and PHC points and named OSM police nodes in the district, excluding locations within 50 m of an existing origin or earlier candidate. Police buildings mapped solely as polygons are absent. Verify site feasibility before considering any deployment.
- Snap distances are straight-line offsets to original mapped road vertices, with no added access time. Flagged sites still participate. Some pins are several kilometres from a road node. Review flagged_sites.csv before interpreting results. The 54 hospitals with unknown capabilities could materially change the comparison. No medical advice or patient outcome inference.
- The dashboard is connected to the API as described in [Step 4](STEP_4.md). See [Step 5](STEP_5.md) for the subsequent external comparison.

## Sources

Roads and police nodes © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/asia/india.html). OSM-derived routing database available here under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Independent source records retain their own terms. See [Step 1 notes](data/STEP_1.md) and [Overture credits](data/credits/CREDITS.txt) for facility and boundary provenance. Third-party Python libraries, including FastAPI, Uvicorn, Pydantic, pytest and HTTPX, are versioned in requirements.txt.

