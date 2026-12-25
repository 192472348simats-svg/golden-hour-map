import { useEffect, useMemo, useState, useRef, type ReactNode } from "react";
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
  FlaskConical,
  ArrowRight,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis } from "recharts";
import { MapView } from "./MapView";
import {
  defaults,
  colors,
  labels,
  coverage,
  rank,
  fmt,
  type Fixture,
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
          <small>SAMPLE DATA</small>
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
  "Drive to hospital",
];
const partColors = ["#96a8c2", "#60a5fa", "#ffba49", "#2dd4bf"];
function Breakdown({ r }: { r: Result["rows"][number] }) {
  const data = Object.fromEntries(r.parts.map((v, i) => [i, v]));
  return (
    <>
      <p>
        {fmt(r.km)} km stretch · {r.mid[1].toFixed(4)}° N, {r.mid[0].toFixed(4)}
        ° E
      </p>
      <h2 style={{ color: colors[r.cls] }}>
        {fmt(r.total)} min · {labels[r.cls]}
      </h2>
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
      {partNames.map((n, i) => (
        <div className="entry" key={n}>
          <i style={{ background: partColors[i] }} />
          {n}
          <b>{fmt(r.parts[i])} min</b>
        </div>
      ))}
      <p>
        Illustrative travel times based on distance from the stretch midpoint.
        No live routing.
      </p>
    </>
  );
}
function SiteInfo({ site }: { site: Site }) {
  return (
    <>
      <p>
        {site.point[1].toFixed(5)}° N, {site.point[0].toFixed(5)}° E
      </p>
      {site.source ? (
        <p>
          Assumed ambulance base at a CHC.{" "}
          <a href={site.source}>NIC location data</a>
        </p>
      ) : (
        ["24×7 emergency", "CT scanner", "Neurosurgeon"].map((name, i) => (
          <div className="entry" key={name}>
            {name}
            <b>
              {site.links[i] ? (
                <a target="_blank" href={site.links[i]}>
                  Yes · Source ↗
                </a>
              ) : (
                "Unknown"
              )}
            </b>
          </div>
        ))
      )}
      <p>
        Desk review · {site.date}. Availability at a specific hour is unknown.
        Scenario switches do not change these records.
      </p>
    </>
  );
}
const definition =
  "Our working definition for head injury care requires 24×7 emergency services, a CT scanner and a neurosurgeon. This is a planning assumption, not a clinical standard.";
function Assumptions({ s, set }: { s: Settings; set: (v: Settings) => void }) {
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
        <button className="reset" onClick={() => set({ ...defaults })}>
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
        Sample model using straight-line distances. Each drive uses other roads
        for the first km, tertiary for the next 2 km, secondary for the next 3
        km, then trunk for NH labels or primary elsewhere. The weather cut
        affects both drives equally.
      </p>
      <p>
        Tight starts at 75% of the limit, capped at 45 minutes. Seven CHCs serve
        as assumed bases. No live traffic or ambulance availability.
      </p>
    </>
  );
}
function App({ data }: { data: Fixture }) {
  const [mode, setMode] = useState(0),
    [s, set] = useState(defaults),
    [dialog, show] = useState(""),
    [site, pick] = useState<Site>(),
    [road, select] = useState(-1);
  const [after, toggle] = useState(false),
    [kind, choose] = useState(0),
    [indices, setIndices] = useState([0, 0]);
  const before = useMemo(() => coverage(data.roads, s, mode), [s, mode, data]);
  const ranked = useMemo(
    () =>
      mode === 2
        ? [
            rank(data.roads, s, before, "base"),
            rank(data.roads, s, before, "upgrade"),
          ]
        : [],
    [before, mode, data, s],
  );
  const action = mode === 2 && after ? ranked[kind][indices[kind]] : undefined;
  const result = useMemo(
    () => (action ? coverage(data.roads, s, mode, action) : before),
    [action, before, s, mode, data],
  );
  const { sums } = result,
    total = sums.reduce((a, b) => a + b, 0),
    tight = Math.min(45, s.limit * 0.75);
  const close = () => {
    show("");
    select(-1);
  };
  const settings = () => show("Assumptions");
  const [open, expand] = useState(false);
  const steps = ["Any hospital", "Can treat head injury", "Fix the gap"];
  return (
    <main className={"mode" + mode}>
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
          <small>
            <FlaskConical size={13} />
            SAMPLE DATA
          </small>
          <button
            className="icon"
            aria-label="About the map"
            onClick={() => show("About the map")}
          >
            <Info />
          </button>
        </div>
      </header>
      <MapView
        compare={mode === 2}
        data={data}
        result={result}
        select={(i) => {
          select(i);
          show(result.rows[i].name + " · Travel time");
        }}
        selected={road}
        openSite={(v) => {
          pick(v);
          show(v.name);
        }}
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
          <Route size={16} /> HIGHWAY COVERAGE
        </div>
        <div className="metric">
          <Animated value={sums[2]} />
          <span>km</span>
        </div>
        <p className="caption">
          of highway beyond the{" "}
          {s.limit === 60 ? "golden hour" : s.limit + " min limit"}
        </p>
        <div className="stack">
          {sums.map((n, i) => (
            <div
              key={i}
              style={{ background: colors[i], width: (n / total) * 100 + "%" }}
            />
          ))}
        </div>
        <div className="total">
          <span>{fmt(total)} km sampled</span>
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
          <button
            className="switchrow"
            role="switch"
            aria-checked={s.include}
            onClick={() => {
              set({ ...s, include: !s.include });
              toggle(false);
            }}
          >
            Include unverified <span className="switch" />
          </button>
          <p className="muted">
            {mode === 0
              ? "Applies to head injury care in steps 2 and 3."
              : s.include
                ? "Best case assumes all unknown services exist."
                : "Unknown services do not qualify."}
          </p>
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
              "Back to any hospital",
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
                  aria-pressed={after === !!i}
                  onClick={() => toggle(!!i)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="cards">
            {ranked.map((options, i) => {
              const item = options[indices[i]];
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
                    <strong>+{fmt(item.km)} km</strong>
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
                      <option key={o.site.name} value={j}>
                        {j + 1}. {o.site.name}
                      </option>
                    ))}
                  </select>
                </article>
              );
            })}
          </div>
          {s.include && (
            <p>
              All hospitals qualify in the best case. Upgrades cannot add
              coverage.
            </p>
          )}
        </section>
      )}
      {dialog && (
        <Drawer title={dialog} close={close}>
          {dialog === "Assumptions" ? (
            <Assumptions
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
                Explore highway access in Sundargarh, Odisha. This preview uses
                a subset of mapped hospitals and highways, seven assumed CHC
                bases and straight-line travel estimates. No live traffic,
                dispatch, clinical advice or routing.
              </p>
              <p>
                {definition} Unverified hospitals are excluded from the baseline
                for head injury care. No confirmed negative service records are
                present in this sample.
              </p>
              <p>
                Rain and night are a speed reduction only. Rural roads may be
                missing. Staff and equipment may be unavailable. Unstable
                patients may need the nearest hospital first. Road coverage
                cannot predict patient outcomes.
              </p>
              <p>
                Step 3 compares each option independently, ranked by newly
                covered kilometres then total minutes saved across samples.
                Intervention costs differ.
              </p>
              <h3>Sources & credits</h3>
              <p>
                © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles ·
                Geohacker India · NIC HealthGIS · Overture Maps via India
                Geodata.{" "}
                <a href="/credits.txt" target="_blank">
                  Data and software credits ↗
                </a>
              </p>
            </>
          ) : road >= 0 ? (
            <Breakdown r={result.rows[road]} />
          ) : (
            site && <SiteInfo site={site} />
          )}
        </Drawer>
      )}
    </main>
  );
}
function Load() {
  const [data, save] = useState<Fixture>(),
    [error, fail] = useState(false);
  useEffect(() => {
    fetch("/sample.json")
      .then((r) => r.json())
      .then((v) => {
        if (!v.roads?.length || !v.base?.features?.length) throw Error();
        save(v);
      })
      .catch(() => fail(true));
  }, []);
  if (data) return <App data={data} />;
  return (
    <div className="loading">
      {error ? (
        <>
          <TriangleAlert />
          Map data unavailable
          <button onClick={() => location.reload()}>Try again</button>
        </>
      ) : (
        <>
          <Sunrise className="animate-pulse" />
          Loading sample map…
        </>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Load />);
