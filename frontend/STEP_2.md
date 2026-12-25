# Frontend preview

Run npm ci and npm run dev from this directory. The in-app sample uses local data and fonts. Run npm run build for production output. Run npm test for the browser checks using Microsoft Edge. Run node snap.mjs with Vite on port 5173 to capture the preview images.

The small fixture uses selected OpenFreeMap z10 road shapes classified as trunk or primary clipped to the preliminary district outline. Consecutive segments use midpoint estimates and may include both carriageways. This preview cannot detect network gaps. No route and confirmed negative service categories therefore have no sample observations. Never report the illustrative totals as coverage.

Use the assumptions drawer for speed, dispatch, scene, weather and limit settings. Only seven of the 17 assumed CHC bases are active to demonstrate adding an ambulance. The remaining ten are sample candidates. Eight hospital points from the Step 1 records are included. Markers around Rourkela are offset slightly at district zoom to prevent overlap. The popup preserves source coordinates.

The generated public/sample.json and src/sites.json are sufficient to run the preview. For provenance see public/credits.txt and data/STEP_1.md in the parent project. The optional scripts extract.mjs and fixture.py use local PBF files in tiles/ named X-Y.pbf and the district.json geometry. facilities.py selects records from the research CSVs. Replace all fixture code at integration.
