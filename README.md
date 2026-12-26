# Golden Hour Map

**Sundargarh, Odisha** · IIT Madras Road Safety Hackathon 2027 · Emergency Care that Saves Crash Victims

Golden Hour Map estimates how long it takes a crash victim to reach care in Sundargarh, Odisha. District planners can compare two changes across **767.47 carriageway km** — adding an ambulance or upgrading a hospital to provide head injury care.

[**Watch the demo on YouTube**](https://www.youtube.com/watch?v=nNHbt0lQmUs) &nbsp; · &nbsp; [Download video (MP4)](https://github.com/192472348simats-svg/golden-hour-map/raw/refs/heads/main/docs/demo/golden-hour-map-demo.mp4) &nbsp; · &nbsp; [Pitch deck (PPTX)](https://github.com/192472348simats-svg/golden-hour-map/raw/refs/heads/main/docs/presentations/GoldenHourMap_Pitch_IITMadras2027.pptx) &nbsp; · &nbsp; [Idea presentation (PPTX)](https://github.com/192472348simats-svg/golden-hour-map/raw/refs/heads/main/docs/presentations/GoldenHourMap_Idea_IITMadras2027.pptx)

[![Watch the Golden Hour Map demo on YouTube. The dashboard shows 287.7 carriageway km beyond an hour in the hospital or CHC scenario.](dashboard.png)](https://www.youtube.com/watch?v=nNHbt0lQmUs)

*Dashed red roads mark estimated journeys over an hour. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Map credits](frontend/public/credits.txt)*

[Walkthrough](#try-the-demo) · [Pilot results](#pilot-results) · [How it works](#how-it-works) · [Run locally](#run-locally) · [Sources](SOURCES.md) · [Limitations](LIMITATIONS.md) · [Validation](STEP_5.md)

## Why Sundargarh

The aim is fewer road deaths. Sundargarh recorded [1,515 road deaths in 2,662 crashes during 2023–2025](https://www.thehansindia.com/odisha/odisha-sees-rise-in-road-accident-deaths-despite-safety-measures-1146230), the highest district road death toll in Odisha over that period. Those figures cannot tell us how many deaths involved delays in care.

A nearby facility may be able to receive a patient who still needs a transfer. The map helps the District Road Safety Committee, health officials and ambulance planners identify stretches where the choice of destination makes a large difference.

> **Planning prototype.** The model uses assumed speeds and ambulance bases. It cannot dispatch ambulances, confirm live hospital availability, advise on patient care or estimate lives saved.

## Try the demo

1. **Hospital or CHC** — Click **Beyond** in the left panel to see a sample journey to a hospital or community health centre (CHC). On State Highway 10, the model estimates 32.1 minutes to reach the crash and 8.9 minutes to reach the hospital from there. Dispatch and time on scene bring the total to **61 minutes**.
2. **Head injury care** — Close the travel-time panel and choose **Check head injury care**. Compare the journey to a hospital with published evidence of 24-hour emergency care, a CT scanner and a neurosurgeon. Toggle *Include unverified* to see how missing records affect the result.
3. **Fix the gap** — Switch off *Include unverified* and select **Compare improvements**. Select each card to model one additional ambulance or one hospital upgrade. Use *Before* and *After* to see which stretches move within 60 minutes.

## Pilot results

The model divides sampled roads into **1,970 intervals** of up to 500 m. It counts separately mapped carriageways independently. Of 767.47 carriageway km, 559.92 are modelled as one-way.

**Carriageway km beyond 60 minutes** with 5 minutes for dispatch, 15 minutes at the scene and no speed reduction

| Destination rule | Default speeds | Faster speeds |
|---|---:|---:|
| Any of 57 hospitals or 17 baseline CHCs | 287.73 | 129.01 |
| Head injury care with all unknown hospital services assumed present | 423.17 | 219.91 |
| Head injury care with all three services documented | 607.58 | 564.11 |
| **Extra carriageway km beyond an hour for head injury care** | **135.43–319.85** | **90.90–435.10** |

The two ranges reflect different assumptions about missing records. They use [unrounded results](verification/sensitivity.csv). Speeds in km/h for trunk, primary, secondary, tertiary and other roads are **50 / 40 / 35 / 30 / 20** by default and **65 / 55 / 45 / 40 / 30** in the faster scenario.

### What to check on the ground

- **Bonai Hospital** leads the hypothetical upgrades at default speeds, bringing an additional **66.76 carriageway km** within the hour. At faster speeds, Government Hospital, Sundargarh leads with **139.17 km**. Its record is separate from Government Medical College and Hospital, Sundargarh.
- **PHC Bankibazar** leads the extra ambulance comparison at both speeds, with gains of **31.61 km** and **33.12 km** respectively. Its pin is **895.78 m** from the road node used for routing. It is one of [18 pins to check](data/processed/flagged_sites.csv).

These comparisons use the documented care rule. Costs differ between interventions. Before choosing a site, verify entrances, actual ambulance locations, service hours and local journey times.

## How it works

**Call to arrival** = dispatch time + drive from an assumed base to the crash + time on scene + drive to an eligible destination.

| Component | Responsibility |
|---|---|
| [Data preparation](data/prepare.py) | Match facilities to locations and record the evidence for each hospital service. |
| [Routing pipeline](pipeline) | Build a directed road network, sample carriageways and precompute travel times for both legs. |
| [FastAPI backend](backend/app) | Apply destination rules, combine travel times and compare interventions. |
| [React dashboard](frontend/src) | Display the map in MapLibre GL JS, explain individual journeys and show coverage changes. |
| [Verification](verification) | Compare routes, check every intervention and repeat the analysis at both speed profiles. |

See the [routing notes](STEP_3.md), [dashboard walkthrough](STEP_4.md) and [validation report](STEP_5.md).

## Data and pilot costs

Roads come from OpenStreetMap. A [third-party GitHub mirror](SOURCES.md#facilities) of Overture Maps Places supplied 56 hospital locations. A mapped medical college building supplies the 57th location. District records and NIC HealthGIS informed the assumed CHC bases. See [sources, credits and review notes](SOURCES.md).

**AI desk review, not confirmed by phone**. Published pages support 13 of 171 hospital service fields. The other 158 remain unknown. Only three hospitals meet all three documented criteria. CHCs qualify as destinations only in the first comparison and never enter the head injury scenarios. [Review the field evidence](data/service_review.csv).

The proposed operator after the pilot is the district health department, reporting to the District Road Safety Committee. On an existing laptop, the estimated cost of **additional software licences is ₹0** for a local demo. Staff time, travel, field verification, vehicles and hospital upgrades still need local estimates.

## Run locally

Use Windows PowerShell, Python 3.12 (64-bit) and Node.js 22.20 with npm. Open PowerShell in the repository root. A normal demo uses the processed data and local map included in this repository. Only installation requires internet access.

### First-time setup

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..
~~~

### Backend in terminal 1

~~~powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

Once the frontend is built, FastAPI serves both the [dashboard](http://127.0.0.1:8000/) and [API documentation](http://127.0.0.1:8000/docs). For a demo, this one process is enough.

<details>
<summary>Optional frontend development server in terminal 2</summary>

Open a second PowerShell window at the repository root.

~~~powershell
Set-Location frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
~~~

Open the [development dashboard](http://127.0.0.1:5173/). Vite forwards `/api` requests to port 8000. Stop either server with `Ctrl+C`.

</details>

<details>
<summary>Port 8000 is busy or Windows reports WinError 10013</summary>

If the [API metadata](http://127.0.0.1:8000/api/meta) already shows this pilot, reuse the running backend. Otherwise, after building the frontend, choose a free port for the combined demo.

~~~powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010
~~~

Open [the combined demo on 8010](http://127.0.0.1:8010/). The development proxy and browser tests still expect port 8000.

</details>

## Tests and reproducibility

Across [1,053 intervention scenarios](verification/summary.json), none of 2,074,410 point comparisons increased the modelled journey time when an option was added. The model estimated longer travel times than OSRM on **all ten archived routes**. The mean difference was 9.97 minutes and the largest was 42.41 minutes. Both use map data. Local ambulance logs are needed to measure real-world error.

<details>
<summary>Run the backend tests, browser tests and offline checks</summary>

Use the repository root after the first-time setup. The browser tests use Microsoft Edge and port 8000. Playwright starts the built application if needed. To capture fresh screenshots, start the backend and run `node snap.mjs` in the frontend directory.

~~~powershell
$py = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $py -m pytest backend/tests -q
& $py -m verification.sensitivity
& $py -m verification.audit
Set-Location frontend
npm.cmd test
Set-Location ..
~~~

</details>

<details>
<summary>Get the raw files and rebuild the routing data</summary>

Skip this for a normal demo. Use a separate checkout and stop the API before replacing matrices. The six raw files are ignored. For the exact pilot, copy them from the original data/raw archive and compare SHA-256 with [the input ledger](data/raw-inputs.csv). Alternatively, these commands fetch the upstream files into an empty directory. Latest or mutable sources can differ. The commands stop on a mismatch to protect reviewed selections.

~~~powershell
New-Item -ItemType Directory -Force data/raw | Out-Null
Import-Csv data/raw-inputs.csv | ForEach-Object {
    $dest = Join-Path data/raw $_.file
    if (!(Test-Path -LiteralPath $dest)) {
        curl.exe -fL --retry 2 $_.url -o $dest
        if ($LASTEXITCODE -ne 0) { throw "Download failed for $dest" }
    }
    if ((Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash -ne $_.sha256) {
        Write-Warning "Different snapshot for $dest"
    }
}
$changed = Import-Csv data/raw-inputs.csv | Where-Object {
    (Get-FileHash -LiteralPath (Join-Path data/raw $_.file) -Algorithm SHA256).Hash -ne $_.sha256
}
if ($changed) { throw "Restore matching pilot inputs or review new data before rebuilding." }
~~~

The eastern and central OSM snapshots are dated 24 December 2026. There is no guarantee those versions remain available online. Changed sources require rechecking IDs, services, boundary, snaps and OSRM endpoints. Keep the selection guard in data/prepare.py. The basemap and ten comparison responses are supplied separately. Neither is downloaded by the routing pipeline.

~~~powershell
$py = (Resolve-Path .\.venv\Scripts\python.exe).Path
foreach ($module in @('data.extract','data.prepare','data.sample_nh','data.check_step1','pipeline.01_roads','pipeline.02_points','pipeline.03_times','verification.sensitivity','verification.audit')) {
    & $py -m $module
    if ($LASTEXITCODE -ne 0) { throw "Failed $module" }
}
~~~

Restart the API after rebuilding. See [routing details](STEP_3.md) for matrix layout. The 432 preliminary screen points are separate from the 1,970 routed intervals.

</details>

## Project author

**B. Vani** · Third-year B.Tech student, Saveetha School of Engineering

Project work includes the Python routing model, FastAPI service, React map, facility evidence review and scenario testing. The [written idea submission](IDEA_SUBMISSION.md) describes the proposed pilot and its evaluation.
