# Golden Hour Map | Sundargarh pilot
![Golden Hour Map dashboard](dashboard.png)

Estimate access from sampled carriageways in Sundargarh, Odisha. This planning model cannot dispatch vehicles or predict survival. See [sources and review notes](SOURCES.md), [limitations](LIMITATIONS.md) and [validation](STEP_5.md).

## Clean Windows setup

Use 64-bit Python 3.12, Node.js 22.20 with npm and PowerShell. Edge is needed for the browser tests. Begin in the project root with the supplied data/processed, data/verified, verification/osrm and frontend/public files. Dependency installation needs internet access. The built dashboard uses local data.

~~~powershell
py -3.12 -m venv .venv
$py = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $py -m pip install -r requirements.txt
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..
& $py -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

Open [the dashboard](http://127.0.0.1:8000/) or [API docs](http://127.0.0.1:8000/docs). Build before starting FastAPI. For development run `npm.cmd run dev` in frontend in another terminal. Its proxy expects port 8000. If that port is unavailable, use a free port such as 8010 for the built dashboard and open that port directly. The automated browser tests assume 8000.

## Tests and offline checks

From the project root, with port 8000 free or already serving this build, run the following. Playwright starts its own FastAPI process if needed. For screenshots start the server above and run `node snap.mjs` inside frontend.

~~~powershell
$py = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $py -m pytest backend/tests -q
& $py -m verification.sensitivity
& $py -m verification.audit
Set-Location frontend
npm.cmd test
Set-Location ..
~~~

## Getting data/raw and rebuilding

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

## Sensitivity

All results below are **carriageway km beyond 60 minutes** out of 767.47. Separately mapped sides count separately. 559.92 carriageway km are modelled as one-way. Assume 5 minutes for the call and dispatch, 15 on scene and no speed reduction. Speeds are in km/h for trunk, primary, secondary, tertiary and other roads in that order.

| Speeds | Any hospital or baseline CHC | Capable, documented | Capable, unknowns present | Extra beyond versus any |
|---|---:|---:|---:|---:|
| 50/40/35/30/20 | 287.73 | 607.58 | 423.17 | 135.43–319.85 |
| 65/55/45/40/30 | 129.01 | 564.11 | 219.91 | 90.90–435.10 |

The ranges compare matched speed profiles using unrounded values. They describe scenarios, not statistical confidence intervals. Any includes 57 hospitals and 17 baseline CHCs. Capable includes 3 hospitals with published evidence for all three fields, or 57 if all unknown fields count as present. Neither capable case admits CHCs. The [six computations and leading interventions](verification/sensitivity.csv) retain full precision.

With documented services, PHC Bankibazar leads the ambulance comparison at both speeds (+31.61 and +33.12 carriageway km). Check its 895.78 m road offset first. The leading hypothetical upgrade changes from Bonai Hospital (+66.76) to Government Hospital, Sundargarh (+139.17). The latter is a different record from the medical college. Check the facility identities and travel speeds before choosing a site. The optimistic case has no eligible hospital upgrades.
