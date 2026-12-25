# Step 4 | Integrated dashboard

Run from golden-hour-map. The compiled dashboard uses the local FastAPI service and committed matrices. The frontend does not compute travel times or rankings.

## Start the dashboard in PowerShell

On this workstation the dependencies are installed and the production build already exists. Start the following command if the service is stopped.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/ and http://127.0.0.1:8000/docs. The backend mounts frontend/dist on startup if it exists. On a fresh checkout, follow the Python setup in STEP_3.md and build the frontend **before** starting the server.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..
```

For development, run npm.cmd run dev in frontend with FastAPI running on port 8000. Vite proxies /api requests. No map key or internet connection is needed for local analysis after setup. Source links require network access.

## What the controls do

Coverage and gains use carriageway km. Divided roads mapped as separate ways contribute both sides. Any mode accepts hospitals and the 17 assumed CHC bases. Both head injury scenarios exclude those CHCs.

- The dashboard gets settings, road dates and counts from GET /api/meta. GET /api/facilities supplies every hospital, assumed base and candidate. A numbered map marker opens a group of nearby sites. A teal plus on a group indicates at least one hospital with documented capabilities.
- Choose a road for the four-part time estimate, midpoint and model-selected facilities. Coverage, travel times and class totals come from POST /api/coverage. The local basemap provides visual context only.
- Fix the gap uses POST /api/recommend for independent options. Selecting a card or dropdown requests a new coverage response for one intervention. Before restores the unchanged scenario. The optional best case on steps 2 and 3 treats unknown fields as present, which can leave no eligible upgrades. The faster profile below the headline compares the same mode, selected intervention, time settings and weather reduction at 65/55/45/40/30 km/h. The coloured map uses the main profile.
- The warning list includes candidate sites that may be inactive. A flagged location remains in the model with no access time to its road node. Site details show the offset and evidence. Facility status always describes the records, including when a hypothetical upgrade is selected.
- See [Step 5](STEP_5.md) for the ten-route external comparison. See STEP_3.md for default assumptions, routing limitations and the offline build.

## Check the integration

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
Set-Location frontend
npm.cmd run build
npm.cmd test
```

Browser tests use Microsoft Edge. Run node snap.mjs with the API serving the compiled frontend on port 8000 for local desktop and mobile screenshots. Frontend credits are available at /credits.txt. The basemap can be rebuilt with extract.mjs and basemap.py from the regional tile inputs documented in the credits and the district polygon.
