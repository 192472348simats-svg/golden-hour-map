# Step 5 | Sundargarh model verification

26 December 2026 IST · Default routing snapshot 24 December 2026

**Golden Hour Map returned a longer drive time than OSRM on all ten draws.** The mean absolute difference was **9.97 minutes**, the median was **6.03 minutes** and the largest was **42.41 minutes**. The mean signed difference (model minus OSRM) was +9.97 minutes. These are comparisons of routing estimates. Neither source measured real ambulance journeys.

## Ten randomly selected drive legs

Python 3.12 sampled ten distinct midpoint indices without replacement from 1,970 rows in points.geojson using seed 2027. Each point had the same selection probability. Short fragments and full 500 m stretches therefore had equal weight. The first five draws used the model-selected assumed CHC base to the crash midpoint, the next three the midpoint to the model-selected destination in any mode, and the last two the midpoint to the model-selected documented capable hospital. No draws were replaced. All ten were routable.

Each request used the original site pin and highway midpoint in travel order. The [OSRM driving service](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) received longitude and latitude to seven decimal places. We used the first returned route, converted [duration from seconds to minutes](https://project-osrm.org/docs/v5.24.0/api/#route-service), and excluded dispatch and scene time. Golden Hour Map used the default five road speeds and no weather reduction. Both use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The online service is operated by FOSSGIS and may use a different map snapshot, road access rules, speed model and snapping method.

| Draw | Point | Road | Origin or destination | Model min | OSRM min | Difference min |
|---|---:|---|---|---:|---:|---:|
| [1](verification/osrm/01.json) | 221 | NH143 | From CHC Lahunipara | 24.22 | 14.51 | +9.71 |
| [2](verification/osrm/02.json) | 1898 | NH520 | From CHC Lahunipara | 15.28 | 9.22 | +6.05 |
| [3](verification/osrm/03.json) | 950 | primary | From CHC Kuarmunda | 11.15 | 7.16 | +3.99 |
| [4](verification/osrm/04.json) | 162 | primary | From CHC Kuarmunda | 27.28 | 17.15 | +10.13 |
| [5](verification/osrm/05.json) | 27 | NH320D | From CHC Bisra | 13.88 | 9.81 | +4.07 |
| [6](verification/osrm/06.json) | 1341 | SH10 | To Shantilata hospital and research center | 6.74 | 4.91 | +1.83 |
| [7](verification/osrm/07.json) | 660 | NH143 | To Fertiliser Hospital | 30.33 | 18.48 | +11.84 |
| [8](verification/osrm/08.json) | 1623 | NH143 | To Bonai Hospital | 10.80 | 7.15 | +3.65 |
| [9](verification/osrm/09.json) | 831 | NH143 | To Jaiprakash Hospital and Research Center | 15.43 | 9.42 | +6.01 |
| [10](verification/osrm/10.json) | 1281 | SH10 | To Jaiprakash Hospital and Research Center | 110.70 | 68.29 | +42.41 |

Calculations use unrounded times. Each draw links to its archived response. [Full comparison CSV](verification/drive_times.csv) includes the request URLs, check times in UTC, model distance by road class, both route lengths and endpoint offsets. The first five draws represent three different CHCs. Both capable-hospital draws ended at Jaiprakash. The sample is too small to establish a district-wide correction factor.

### Investigating the largest difference

From SH10 point 1281 to Jaiprakash Hospital, the model reported 110.70 minutes and OSRM reported 68.29. The computed lengths were 73.839 km and 73.833 km respectively. Golden Hour Map treated 72.37 km of its path as primary road at an assumed 40 km/h. OSRM's total distance and duration imply about 64.9 km/h overall. This suggests the speed assumptions are worth checking against observed trips. Similar distances alone do not prove the paths were identical.

NetworkX independently reproduced the ten stored travel times from the contracted directed graph, including the direction of the hospital leg. This checks the matrix calculations but shares the underlying road data. The comparison does not verify ambulance availability, the nearest hospital's clinical readiness or patient outcomes. We left all speed assumptions unchanged. Treat the beyond-limit carriageway km and intervention rankings as sensitive to these assumptions.

## Does adding an option ever make a point worse?

**Zero increases in 2,074,410 point comparisons.** We applied each of 63 candidate bases and 54 upgrades individually at all 1,970 points for nine combinations of settings. The default capable-hospital case alone accounts for 230,490 checks.

- Modes were hospital or baseline CHC, documented capability, and capability including unverified services.
- Profiles were defaults, defaults with a 40% speed reduction, and a sensitivity test with trunk through other speeds of 35, 45, 30, 25 and 15 km/h, 7 minutes dispatch, 20 minutes at scene and a 50-minute limit. The sensitivity test is illustrative.
- The audit also recalculated newly covered carriageway km and minutes saved from the resulting arrays and checked the top five lists. An upgrade to an already eligible destination has no effect. [All 1,053 intervention runs](verification/interventions.csv) are included.

With other inputs fixed, adding a base or an eligible hospital expands one set of choices. A minimum over that larger set can only stay the same or fall. Scaling by a positive weather factor and adding fixed minutes preserve the ordering. This reasoning assumes an additional resource, without relocating an existing one or modelling competition for it.

## Speed and evidence sensitivity

See [all six cases and ranges](README.md#sensitivity) and [unrounded results](verification/sensitivity.csv). Run `python -m verification.sensitivity` from the project root.

## Outstanding evidence

[Every missing capability field](verification/unverified_fields.csv) is listed with the hospital ID, name, field, corresponding evidence column, coordinates, review date and notes. The audit reconciled the source CSV against the records used by the engine. It checked for source and date metadata on recorded values and did not re-confirm staffing by telephone.

| Field | Unknown out of 57 |
|---|---:|
| 24×7 emergency | 52 |
| CT scanner | 52 |
| Neurosurgeon | 54 |
| **Total** | **158 of 171 fields** |

54 hospitals have at least one unknown. The other three meet the working definition on published evidence. Unknown fields fail the baseline capability test and should not be read as confirmed absences. See [Step 1 research notes](data/STEP_1.md) for directory gaps.

The [17 assumed origins and 63 candidate sites](verification/assumed_origins.csv) are distinct from hospital capability gaps. Location sources do not confirm ambulance deployment. [18 sites](data/processed/flagged_sites.csv) exceed the 500 m offset threshold, including the leading ambulance candidate PHC Bankibazar at 895.78 m. The model omits travel between facility pins and snapped nodes. None of the ten external draws tested a flagged facility.

## Reproduce offline

From golden-hour-map with the Step 3 environment installed, run the following commands.

```powershell
.\.venv\Scripts\python.exe -m verification.audit
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

The audit checks that the selected coordinates match the saved requests before reusing the local responses. [Machine-readable summary](verification/summary.json) and the CSVs are regenerated. The separate verification.routes module requests only missing responses and spaces public requests at least 1.5 seconds apart. A new service snapshot can change results.
