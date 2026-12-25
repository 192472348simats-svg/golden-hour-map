import { useEffect, useState, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  MapPin,
  Sunrise,
  Info,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  X,
  Ambulance,
  Hospital,
  Plus,
  Route,
  TriangleAlert,
  MousePointer2,
  ArrowRight,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis } from "recharts";
import { MapView } from "./MapView";
import {
  bootstrap,
  useScenario,
  minutes,
  colors,
  labels,
  fmt,
  type Dataset,
  type Settings,
  type Site,
  type Result,
} from "./model";
import "maplibre-gl/dist/maplibre-gl.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./styles.css";

function Animated({ value }: { value: number }) {
  const [num, set] = useState(value);
  const previous = useRef(value);
  useEffect(() => {
    let frame = 0,
      start = performance.now(),
      from = previous.current;
    function tick(t: number) {
      const p = Math.min(1, (t - start) / 480);
      previous.current = from + (value - from) * (1 - (1 - p) ** 3);
      set(previous.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) set(value);
    else frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{fmt(num)}</>;
}
function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <div className="flex items-center justify-between gap-2">
          <small>PLANNING ESTIMATE</small>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <h2>{title}</h2>
        {children}
      </section>
    </dialog>
  );
}
const partNames = [
  "Call & dispatch",
  "Ambulance to crash",
  "Time at scene",
  "Drive to destination",
];
const partColors = ["#96a8c2", "#60a5fa", "#ffba49", "#2dd4bf"];
function Breakdown({
  r,
  inspect,
}: {
  r: Result["rows"][number];
  inspect: (site: Site) => void;
}) {
  const data = Object.fromEntries(r.parts.map((v, i) => [i, v]));
  return (
    <>
      <p>
        {Math.round(r.km * 1000)} m stretch · {r.mid[1].toFixed(4)}° N,{" "}
        {r.mid[0].toFixed(4)}° E
      </p>
      <h2 style={{ color: colors[r.cls] }}>
        {r.total === null
          ? "No route"
          : minutes(r.total) + " · " + labels[r.cls]}
      </h2>
      {r.total !== null && (
        <BarChart
          width={284}
          height={26}
          layout="vertical"
          data={[data]}
          margin={{ left: 0, right: 0, top: 0, bottom: 0 }}
        >
          <XAxis type="number" hide domain={[0, r.total]} />
          <YAxis type="category" hide />
          {r.parts.map((_, i) => (
            <Bar
              key={i}
              dataKey={String(i)}
              stackId="time"
              fill={partColors[i]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      )}
      {partNames.map((n, i) => (
        <div className="entry" key={n}>
          <i style={{ background: partColors[i] }} />
          {n}
          <b>{minutes(r.parts[i])}</b>
        </div>
      ))}
      <h3>Modelled journey</h3>
      {[r.base, r.hospital].map(
        (site, i) => site && <SiteRow site={site} key={i} inspect={inspect} />,
      )}
      <p>
        Times use the fastest mapped roads from an assumed base to the midpoint,
        then to a destination. Only the first mode includes CHCs. No live
        dispatch.{" "}
        <a
          target="_blank"
          href={"https://www.openstreetmap.org/way/" + r.osmid}
        >
          View road ↗
        </a>
      </p>
    </>
  );
}
function SiteRow({
  site,
  inspect,
}: {
  site: Site;
  inspect: (site: Site) => void;
}) {
  return (
    <button className="siteRow" onClick={() => inspect(site)}>
      <span>
        {site.name}
        <small>
          {site.base_status
            ? site.candidate
              ? "Candidate base"
              : "Assumed base"
            : site.status?.replace("_", " ")}{" "}
          {site.flagged && " · ⚠ " + Math.round(site.snap_m) + " m offset"}
        </small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}
function SiteInfo({ site }: { site: Site }) {
  const fields = [
    ["24×7 emergency", site.emergency_24x7, site.emergency_source],
    ["CT scanner", site.ct_scan, site.ct_source],
    ["Neurosurgeon", site.neurosurgeon, site.neuro_source],
  ];
  return (
    <>
      <p>
        {site.lat.toFixed(5)}° N, {site.lon.toFixed(5)}° E
      </p>
      <p className={site.flagged ? "warning" : ""}>
        {site.flagged ? "⚠ Verify location · " : ""}
        {Math.round(site.snap_m)} m to the nearest road node. The model excludes
        access time.
      </p>
      {site.base_status ? (
        <p>
          {site.candidate
            ? "Candidate location for one additional ambulance."
            : "Assumed CHC base and destination in the first mode only. No head-injury capability assigned."}{" "}
          <a href={site.source} target="_blank">
            Location source ↗
          </a>
        </p>
      ) : (
        fields.map(([label, value, link]) => (
          <div className="entry" key={label}>
            {label}
            <b>
              {value === "unknown" || !link ? (
                "Unknown"
              ) : (
                <a target="_blank" href={link}>
                  {value === "yes" ? "Yes" : "No"} · Source ↗
                </a>
              )}
            </b>
          </div>
        ))
      )}
      {site.checked_by && (
        <p>
          {site.checked_by}.{" "}
          <a href={site.source} target="_blank">
            {site.source?.includes("openstreetmap.org")
              ? "OpenStreetMap building"
              : "Overture via third-party GitHub mirror (ZIP)"}{" "}
            ↗
          </a>
        </p>
      )}
      <p>
        Record date · {site.source_date}. {site.notes} Scenario changes do not
        alter source records.
      </p>
    </>
  );
}
const definition =
  "Our working definition for head injury care requires 24×7 emergency services, a CT scanner and a neurosurgeon. This is a planning assumption, not a clinical standard.";
function Assumptions({
  s,
  set,
  data,
}: {
  s: Settings;
  set: (v: Settings) => void;
  data: Dataset;
}) {
  const slider = (
    key: Exclude<keyof Settings, "include">,
    label: string,
    min: number,
    max: number,
    unit = "min",
  ) => (
    <label className="slider" key={key}>
      {label}
      <b>
        {s[key]} {unit}
      </b>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={s[key]}
        style={{
          background: `linear-gradient(to right,#ffc058 ${((s[key] - min) * 100) / (max - min)}%,#334254 0)`,
        }}
        onChange={(e) => set({ ...s, [key]: +e.target.value })}
      />
    </label>
  );
  return (
    <>
      <div className="flex items-center justify-between">
        <h3>Time settings</h3>
        <button className="reset" onClick={() => set({ ...data.defaults })}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>
      {slider("call", "Call and dispatch", 0, 30)}
      {slider("scene", "Time at scene", 0, 45)}
      {slider("limit", "Time limit", 30, 120)}
      {slider("cut", "Night / rain speed cut", 0, 40, "%")}
      <h3>Assumed road speeds</h3>
      {(["trunk", "primary", "secondary", "tertiary", "other"] as const).map(
        (k) => slider(k, k[0].toUpperCase() + k.slice(1), 5, 100, "km/h"),
      )}
      <p>
        Each drive follows the fastest directed route using the assumed speeds
        above. The weather cut reduces speeds on both drives equally. Call and
        scene times stay fixed. The faster comparison uses 65, 55, 45, 40 and 30
        km/h in the same road order, with the same speed cut.
      </p>
      <p>
        Tight starts at 75% of the limit, capped at 45 minutes.{" "}
        {data.meta.assumed_bases} CHCs are assumed bases. Travel starts and ends
        at the nearest mapped road nodes, without access time. No live traffic
        or ambulance availability.
      </p>
    </>
  );
}
function App({ data }: { data: Dataset }) {
  const [mode, setMode] = useState(0),
    [s, set] = useState(data.defaults),
    [dialog, show] = useState(""),
    [site, pick] = useState<Site>(),
    [road, select] = useState(-1);
  const [after, toggle] = useState(false),
    [kind, choose] = useState(0),
    [indices, setIndices] = useState([0, 0]);
  const [open, expand] = useState(false);
  const [group, setGroup] = useState<Site[]>([]);
  const inspect = (v: Site) => {
    pick(v);
    select(-1);
    show(v.name);
  };
  const {
    ranked,
    result,
    action,
    choice,
    error,
    pending,
    retry,
    fastKm,
    fastError,
  } = useScenario(data, mode, s, kind, indices, after);
  if (!result) return <LoadState error={error} retry={retry} />;
  const { sums } = result,
    total = sums.reduce((a, b) => a + b, 0),
    tight = Math.min(45, s.limit * 0.75);
  const close = () => {
    show("");
    select(-1);
  };
  const settings = () => show("Assumptions");
  const steps = ["Hospital or CHC", "Head injury care", "Fix the gap"];
  return (
    <main className={"mode" + mode} aria-busy={pending}>
      <header>
        <div className="brand">
          <Sunrise strokeWidth={2.2} />
          <h1>
            Golden Hour <span>Map</span>
          </h1>
        </div>
        <div className="location">
          <MapPin size={16} /> Sundargarh, Odisha
        </div>
        <div className="ml-auto flex items-center gap-3">
          <button
            onClick={() => {
              setGroup([...data.sites.values()].filter((v) => v.flagged));
              show("Map pins to check");
            }}
          >
            <small>
              <TriangleAlert size={14} />
              {data.meta.flagged_ids.length} map pins to check
            </small>
          </button>
          <button
            className="icon"
            aria-label="About the map"
            onClick={() => show("About the map")}
          >
            <Info />
          </button>
        </div>
      </header>
      {(error || pending) && (
        <div className="sync" role="status">
          {error ? (
            <>
              <TriangleAlert />
              Could not load this scenario.{" "}
              <button onClick={retry}>Retry</button>
            </>
          ) : (
            <>Updating road coverage…</>
          )}
        </div>
      )}
      <MapView
        openGroup={(sites) => {
          setGroup(sites);
          show("Nearby facilities");
        }}
        compare={mode === 2}
        data={data}
        result={result}
        select={(i) => {
          select(i);
          show(result.rows[i].name + " · Travel time");
        }}
        selected={road}
        openSite={inspect}
        action={action}
      />
      <nav aria-label="Planning steps" className="glass">
        {steps.map((name, i) => (
          <button
            key={name}
            aria-pressed={i === mode}
            onClick={() => {
              setMode(i);
              toggle(false);
              expand(false);
            }}
          >
            <b>{i + 1}</b>
            <span>{name}</span>
          </button>
        ))}
      </nav>
      <aside className={"glass " + (open ? "expanded" : "")}>
        <button
          className="handle"
          aria-label="Toggle coverage details"
          onClick={() => expand(!open)}
        >
          <ChevronDown />
        </button>
        <div className="eyebrow">
          <Route size={16} /> CARRIAGEWAY COVERAGE
        </div>
        <div className="metric">
          <Animated value={sums[2]} />
          <span>carriageway km</span>
        </div>
        <p className="caption">
          beyond the {s.limit === 60 ? "golden hour" : s.limit + " min limit"}
        </p>
        <div className="estimate">
          <span>Model estimate, assumed speeds</span>
          <span
            className="faster"
            title="Trunk, primary, secondary, tertiary and other roads at 65/55/45/40/30 km/h with the same weather cut"
          >
            Faster profile{" "}
            <b>
              {fastError
                ? "Unavailable"
                : fastKm == null
                  ? "…"
                  : fmt(fastKm) + " km"}
            </b>
          </span>
        </div>
        <div className="roadKey" aria-label="Road colour legend">
          {labels.map((label, i) => (
            <span key={label}>
              <i
                style={{ borderColor: colors[i] }}
                className={i === 2 ? "dash" : ""}
              />
              {label}
            </span>
          ))}
        </div>
        <div className="stack">
          {sums.map((n, i) => (
            <div
              key={i}
              style={{ background: colors[i], width: (n / total) * 100 + "%" }}
            />
          ))}
        </div>
        <div className="total">
          <span>{fmt(total)} carriageway km</span>
          <span>{fmt((sums[2] / total) * 100)}% beyond</span>
        </div>
        <div className="details">
          <div className="rows">
            {labels.map((n, i) => (
              <button
                key={n}
                disabled={!sums[i]}
                title={"Inspect a " + n.toLowerCase() + " stretch"}
                onClick={() => {
                  const j = result.rows.findIndex((r) => r.cls === i);
                  select(j);
                  show(result.rows[j].name + " · Travel time");
                }}
              >
                <em
                  style={{ borderColor: colors[i] }}
                  className={i === 2 ? "dash" : ""}
                />
                {n}
                <span>
                  {
                    [
                      "< " + tight + " min",
                      tight + "–" + s.limit + " min",
                      "> " + s.limit + " min",
                      "Map gap",
                    ][i]
                  }
                </span>
                <b>{fmt(sums[i])} km</b>
              </button>
            ))}
          </div>
          <div className="divider" />
          <button className="assume" onClick={settings}>
            <SlidersHorizontal size={17} /> Assumptions{" "}
            <ChevronRight size={17} />
          </button>
          <div className="summary">
            <span>
              Dispatch <b>{s.call}m</b>
            </span>
            <span>
              Scene <b>{s.scene}m</b>
            </span>
            <span>
              Limit <b>{s.limit}m</b>
            </span>
          </div>
          {mode !== 0 && (
            <>
              <button
                className="switchrow"
                role="switch"
                aria-checked={s.include}
                onClick={() => {
                  set({ ...s, include: !s.include });
                  setIndices([0, 0]);
                  choose(0);
                  toggle(false);
                }}
              >
                Include unverified <span className="switch" />
              </button>
              <p className="muted">
                {s.include
                  ? "Best case assumes all unknown services exist."
                  : "Unknown services do not qualify."}
              </p>
            </>
          )}
          <button
            className="directory"
            onClick={() => {
              setGroup([...data.hospitals, ...data.bases]);
              show("Facility directory");
            }}
          >
            {data.hospitals.length} hospitals ·{" "}
            {data.meta.hospital_counts.capable} capable ·{" "}
            {data.meta.assumed_bases} assumed bases <ChevronRight size={13} />
          </button>
          {mode !== 0 && <p className="definition">{definition}</p>}
        </div>
        <button
          className="next"
          onClick={() => {
            if (mode === 2) {
              setMode(0);
              toggle(false);
            } else setMode(mode + 1);
            expand(false);
          }}
        >
          {
            [
              "Check head injury care",
              "Compare improvements",
              "Back to hospital or CHC",
            ][mode]
          }
          <ArrowRight size={17} />
        </button>
      </aside>
      <div className="legend glass">
        <span>
          <i className="yes">
            <Plus />
          </i>
          Capable
        </span>
        <span>
          <i className="unknown">
            <Plus />
          </i>
          Unverified
        </span>
        <span className="absent">
          <i>
            <X />
          </i>
          Not capable
        </span>
      </div>
      <button
        className="mobileSettings glass"
        aria-label="Edit assumptions"
        onClick={settings}
      >
        <SlidersHorizontal />
      </button>
      {mode !== 2 ? (
        <div className="hint">
          <MousePointer2 size={15} /> Select a highway stretch to see travel
          time
        </div>
      ) : (
        <section className="compare glass">
          <div className="comparehead">
            <span>Newly within {s.limit} min · Costs differ</span>
            <div>
              {["Before", "After"].map((t, i) => (
                <button
                  key={t}
                  disabled={i === 1 && !choice}
                  aria-pressed={after === !!i}
                  onClick={() => toggle(!!i)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="cards">
            {!ranked.length && <p>Loading ranked options…</p>}
            {ranked.map((options, i) => {
              const item = options[indices[i]];
              if (!item)
                return (
                  <article key={i}>
                    <p>
                      {i
                        ? "No eligible upgrades remain."
                        : "No additional bases available."}
                    </p>
                  </article>
                );
              return (
                <article key={i} className={kind === i ? "picked" : ""}>
                  <button
                    aria-pressed={kind === i}
                    onClick={() => {
                      choose(i);
                      toggle(true);
                    }}
                  >
                    {i ? <Hospital /> : <Ambulance />}
                    {i ? "Upgrade this hospital" : "Add an ambulance here"}
                    <strong>
                      +{fmt(item.km)}{" "}
                      <span className="unit">carriageway km</span>
                    </strong>
                  </button>
                  <select
                    aria-label={i ? "Hospital options" : "Ambulance options"}
                    value={indices[i]}
                    onChange={(e) => {
                      setIndices(
                        indices.map((v, j) => (j === i ? +e.target.value : v)),
                      );
                      choose(i);
                      toggle(true);
                    }}
                  >
                    {options.map((o, j) => (
                      <option key={o.site.id} value={j}>
                        {j + 1}. {o.site.name}
                        {o.site.flagged ? " ⚠" : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    className={"offset " + (item.site.flagged ? "warn" : "")}
                    onClick={() => inspect(item.site)}
                  >
                    {item.site.flagged ? "⚠ Check pin · " : "Site details · "}
                    {Math.round(item.site.snap_m)} m offset ↗
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {dialog && (
        <Drawer title={dialog} close={close}>
          {[
            "Nearby facilities",
            "Map pins to check",
            "Facility directory",
          ].includes(dialog) ? (
            <>
              {dialog === "Map pins to check" ? (
                <p>
                  These sites are more than 500 m from a mapped road node. They
                  remain in the analysis with no access time. Check the pins
                  before using the estimates.
                </p>
              ) : (
                <p>
                  Choose a site to inspect its source and location. Amber dots
                  indicate an offset over 500 m.
                </p>
              )}
              {group.map((v) => (
                <SiteRow site={v} inspect={inspect} key={v.id} />
              ))}
            </>
          ) : dialog === "Assumptions" ? (
            <Assumptions
              data={data}
              s={s}
              set={(v) => {
                set(v);
                toggle(false);
                setIndices([0, 0]);
              }}
            />
          ) : dialog === "About the map" ? (
            <>
              <p>
                Sundargarh district, Odisha ·{" "}
                {data.meta.points.toLocaleString()} highway points. Road
                snapshot {Object.values(data.meta.osm_dates)[0].slice(0, 10)}.
                The network includes a 50 km buffer. Carriageway km include both
                sides of a divided road when mapped individually. Numbered
                markers group sites. A teal plus indicates at least one capable
                hospital. Click to inspect nearby sites.
              </p>
              <p>
                {definition} Of {data.hospitals.length} hospitals,{" "}
                {data.meta.unverified} have missing evidence. The best case
                assumes unknown services exist. All {data.meta.assumed_bases}{" "}
                baseline ambulance locations are assumed. This tool provides no
                clinical advice or live routing.
              </p>
              <p>
                Rain and night are a speed reduction only. Rural roads may be
                missing. Staff and equipment may be unavailable. Unstable
                patients may need the nearest hospital first. Road coverage
                cannot predict patient outcomes.
              </p>
              <p>
                Fix the gap compares each option independently, ranked by newly
                covered carriageway km then total minutes saved across samples.
                Intervention costs differ.
              </p>
              <h3>Sources & credits</h3>
              <p>
                © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles ·
                Geohacker India · NIC HealthGIS · Hospital pins from Overture
                Maps via the third-party India Geodata GitHub mirror, except the
                Sundargarh medical college building from OpenStreetMap.{" "}
                <a href="/credits.txt" target="_blank">
                  Data and software credits ↗
                </a>
              </p>
            </>
          ) : road >= 0 ? (
            <Breakdown r={result.rows[road]} inspect={inspect} />
          ) : (
            site && <SiteInfo site={site} />
          )}
        </Drawer>
      )}
    </main>
  );
}

function LoadState({ error, retry }: { error: boolean; retry: () => void }) {
  return (
    <div className="loading" role="status">
      {error ? (
        <>
          <TriangleAlert />
          Planning data unavailable. <button onClick={retry}>Try again</button>
        </>
      ) : (
        <>
          <Sunrise className="animate-pulse" />
          Loading carriageway coverage…
        </>
      )}
    </div>
  );
}
function Load() {
  const [data, save] = useState<Dataset>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    bootstrap(controller.signal)
      .then(save)
      .catch(() => fail(true));
    return () => controller.abort();
  }, []);
  if (data) return <App data={data} />;
  return <LoadState error={error} retry={() => location.reload()} />;
}
createRoot(document.getElementById("root")!).render(<Load />);
