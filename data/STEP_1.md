# Step 1 | Sundargarh facility screen
Desk review on 26 December 2026. **Continue to a routing test.** No operational coverage estimate yet.

## What the comparison found

The 57 selected hospital records comprise 23 in Sundargarh and 34 in the 50 km buffer. Apollo and Jaiprakash in Rourkela and Shanti Bhavan Medical Center in Simdega have published evidence of round-the-clock emergency care, CT and a neurosurgeon. See [hospital records](verified/hospitals.csv) for each link. This working definition cannot establish shift availability. Date means date checked. [AI desk review, not confirmed by phone](service_review.csv). All 158 unknown fields are excluded from the capability test. Missing evidence could exaggerate the gap.

The screen uses 432 national highway sample points. Each clipped line starts at 250 m and repeats every 500 m. Short fragments may be missed and parallel lines can overlap. At each point add the spherical distances from the closest assumed base and to the closest eligible destination (including the 17 CHCs in any mode only). Allow 40 minutes of driving after 5 minutes dispatch and 15 on scene, with no weather reduction. Test a common assumed speed on both legs.

| Speed | Any within budget | Documented services within budget | Any only |
|---|---:|---:|---:|
| 50 km/h | 406 | 165 | 241 |
| 40 km/h | 371 | 138 | 233 |
| 30 km/h | 291 | 112 | 179 |

These are optimistic point counts. The gap persists in this screen, but detours, missing facilities, road classes and one-way restrictions can change it. No claim about routed carriageway km, treatment, or deaths prevented. Replace this preliminary sample with the specified directed OSM network and full highway selection for routing. Keep screen_points.csv out of app results.

## Evidence and open questions

- [District list](https://sundaragada.odisha.gov.in/sites/default/files/2023-07/2021042553_0.pdf) rows 1–17 matched to NIC CHCs by name, including spelling variants S. Balang/S Bolanga, Lahunipada/Lahunipara, Koira/Koida and Kuanrmunda/Kuarmunda. Verify pins in the field. Ekma omitted. All 17 are assumed origins and any-mode destinations only. The [NHM 108 roster](https://nhmodisha.gov.in/wp-content/uploads/2024/02/Achievement.pdf) reports September 2014. No current deployments established.
- [PM-JAY](https://hem.nha.gov.in/search) returned a JavaScript shell. Browser unavailable. District results remain unchecked. [Policybazaar](https://www.policybazaar.com/hospitals/pmjay/sundargarh/) is a lead only. Empanelment alone proves none of the three services.
- [RGH historical report](https://www.orissapost.com/crunch-situation-in-rourkela-govt-hospital/) conflicts with later [NHM CT programme records](https://nhmodisha.gov.in/wp-content/uploads/2024/09/RGH-Rourkella-PIP-2024-26.pdf#page=406). Confirm scanner operation at RGH and Sundargarh DHH. [Hi-Tech](https://www.hi-techmedicalrkl.hi-techgroup.org/diagnosticServices.php) describes planned CT. IGH and the Apollo extension have separate listings. Check shared entrances and resources before upgrades.
- [GMCH Sundargarh](https://sundaragada.odisha.gov.in/sites/default/files/2026-08/3747_0.pdf) uses the [OSM hospital building](https://www.openstreetmap.org/way/961351137) in Sundargarh. The Overture pin in Rourkela was rejected. [BMRC Jharsuguda](https://www.bmrcjharsuguda.com/Neurosurgery) needs a reliable pin and roster check. Confirm these and other buffer facilities before interpreting a gap. The selected directory is incomplete. Many hospital entries have only mapping evidence. Check crash admissions, aliases and entrances. The 500 m node check requires the later road graph.

## Provenance and repeatability

Run python data/check_step1.py from golden-hour-map with Python 3. The check uses only local CSVs and the standard library. [Locations](verified/locations.csv) retains original IDs, source downloads, state and approximate distance to the district. Zero means inside or touching. Coordinates are rounded to seven decimals, which does not imply survey precision.

- [Overture Maps Places via third-party GitHub mirror India Geodata](https://docs.overturemaps.org/attribution/#places), 18 November 2026. Selected and reformatted hospital points. See [credits and licences](credits/CREDITS.txt) and accompanying terms. [NIC HealthGIS](https://github.com/planemad/india_health_facilities) via India Geodata, [GODL](https://www.data.gov.in/Godl), original survey date unknown.
- [Geohacker India district layer](https://github.com/geohacker/india/tree/master/district) used for preliminary screening in UTM 45N. Check current boundaries and reuse terms before public distribution. [National highways via India Geodata and datta07](https://github.com/yashveeeeeeer/india-geodata/tree/main/data/infrastructure/national-highways) used only for this screen. No OSM routes computed.
- Local raw inputs are ignored. extract.py reads district.json, hospitals.zip and nic.geojson using Shapely and pyproj. It creates short.json. prepare.py uses manually selected row indices tied to that exact extract. Do not reuse indices on different downloads. sample_nh.py reads district.json and nh.json. The CSV check needs none of these downloads.
