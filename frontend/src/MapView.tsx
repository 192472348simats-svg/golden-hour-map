import { Fragment, useEffect, useRef, useState, useMemo } from "react";
import maplibregl from "maplibre-gl";
import { Plus, Minus, Scan, Layers, Ambulance, X } from "lucide-react";
import {
  colors,
  minutes,
  position,
  type Result,
  type Site,
  type Dataset,
  type Point,
  type Action,
} from "./model";

const world = (p: Point) => {
  const a = maplibregl.MercatorCoordinate.fromLngLat(p);
  return [a.x, a.y];
};
const [cx, cy] = world([84.45, 22.066]);
const pos = (p: Point) => {
  const [x, y] = world(p);
  return [(x - cx) * 180000, (y - cy) * 180000];
};
const path = (points: Point[]) =>
  "M" +
  points
    .map((p) =>
      pos(p)
        .map((v) => v.toFixed(2))
        .join(","),
    )
    .join("L");
const paint: Record<string, string> = {
  forest: "#152e35",
  water: "#1d415b",
  river: "#25506a",
  road: "#334454",
  district: "#20354b",
};
const highlight = [
  "Sundergarh",
  "Rajgangpur",
  "Bonaigarh",
  "Rourkela",
  "Koira",
  "Biramitrapur",
  "Bargaon",
  "Subdega",
];
const show = [
  ...highlight,
  "Jharsuguda",
  "Raigarh",
  "Deogarh",
  "Jashpur Nagar",
  "Barbil",
  "Sambalpur",
  "Gua",
  "Joda",
  "Rengali",
  "Kansabel",
  "Kendujhar",
  "Belpahar",
  "Chakradharpur",
];
export function MapView({
  data,
  result,
  select,
  selected,
  openSite,
  openGroup,
  action,
  compare,
}: {
  data: Dataset;
  result: Result;
  select: (i: number) => void;
  selected: number;
  openGroup: (sites: Site[]) => void;
  openSite: (s: Site) => void;
  action?: Action;
  compare: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<maplibregl.Map | null>(null);
  const [view, setView] = useState({ w: 1, h: 1, scale: 1, x: 0, y: 0 });
  const [layers, setLayers] = useState(false),
    [pins, setPins] = useState(true),
    [bases, setBases] = useState(false),
    [fallback, setFallback] = useState(false);
  const reset = useRef(() => {});
  const paths = useMemo(() => result.rows.map((r) => path(r.path)), [result]);
  // Continue the dashes across adjacent sub-500 m segments on each OSM way.
  const lines = useMemo(() => {
    const stretches: {
      id: number;
      cls: number;
      points: Point[];
      active: boolean;
    }[] = [];
    result.rows.forEach((r, i) => {
      const last = stretches.at(-1);
      const end = last?.points.at(-1);
      if (
        last &&
        last.id === r.osmid &&
        last.cls === r.cls &&
        !last.active &&
        selected !== i &&
        end &&
        end[0] === r.path[0][0] &&
        end[1] === r.path[0][1]
      )
        last.points.push(...r.path.slice(1));
      else
        stretches.push({
          id: r.osmid,
          cls: r.cls,
          points: [...r.path],
          active: i === selected,
        });
    });
    // Join through way boundaries, including reversed geometry. Stop at branches.
    // Keep the original sample paths for picking and the journey breakdown.
    type Stretch = (typeof stretches)[number];
    const ends = new Map<string, Stretch[]>();
    for (const s of stretches) {
      if (s.cls !== 2 || s.active) continue;
      for (const end of [s.points[0], s.points.at(-1)!]) {
        const key = end.join(",");
        const group = ends.get(key) ?? [];
        group.push(s);
        ends.set(key, group);
      }
    }
    const used = new Set<Stretch>();
    const extend = (points: Point[]) => {
      while (true) {
        const key = points.at(-1)!.join(",");
        const links = ends.get(key);
        if (links?.length !== 2) return;
        const next = links.find((s) => !used.has(s));
        if (!next) return;
        used.add(next);
        const chain =
          next.points[0].join(",") === key
            ? next.points
            : [...next.points].reverse();
        points.push(...chain.slice(1));
      }
    };
    const joined = [];
    for (const s of stretches) {
      if (used.has(s)) continue;
      used.add(s);
      const points = [...s.points];
      if (s.cls === 2 && !s.active) {
        extend(points);
        extend(points.reverse());
      }
      joined.push({
        cls: s.cls,
        active: s.active,
        d: path(points),
        length: points.length,
      });
    }
    return joined.sort(
      (a, b) => Number(a.active) - Number(b.active) || a.length - b.length,
    );
  }, [result, selected]);
  const district = data.base.features.at(-1)!.geometry as GeoJSON.Polygon;
  const boundary = useMemo(
    () => path(district.coordinates[0] as Point[]),
    [district],
  );
  useEffect(() => {
    const el = host.current!;
    let m: maplibregl.Map | undefined;
    try {
      m = new maplibregl.Map({
        container: el,
        style: {
          version: 8,
          sources: { local: { type: "geojson", data: data.base } },
          layers: [
            {
              id: "bg",
              type: "background",
              paint: { "background-color": "#101d2a" },
            },
            ...Object.entries(paint).map(
              ([k, color]): maplibregl.LayerSpecification => ({
                id: k,
                source: "local",
                filter: ["==", "kind", k],
                ...(["river", "road"].includes(k)
                  ? {
                      type: "line" as const,
                      paint: {
                        "line-color": color,
                        "line-width": k === "river" ? 1.25 : 1.1,
                      },
                    }
                  : {
                      type: "fill" as const,
                      paint: {
                        "fill-color": color,
                        "fill-opacity": k === "district" ? 0.32 : 1,
                      },
                    }),
              }),
            ),
          ],
        },
        attributionControl: false,
        center: [84.45, 22.066],
        zoom: 8,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxZoom: 14,
        minZoom: 4,
        renderWorldCopies: false,
      });
      m.touchZoomRotate.disableRotation();
      m.keyboard.disableRotation();
      map.current = m;
      m.on("move", () => {
        const p = m!.project([84.45, 22.066]);
        setView({
          w: el.clientWidth,
          h: el.clientHeight,
          x: p.x,
          y: p.y,
          scale: (512 * 2 ** m!.getZoom()) / 180000,
        });
      });
    } catch {
      setFallback(true);
    }
    reset.current = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const narrow = matchMedia("(max-width:900px)").matches;
      const top = narrow ? 32 : 88,
        bottom = narrow ? (compare ? 28 : 55) : compare ? 246 : 90;
      const scale = Math.min(
        w / (narrow ? 1080 : 1120),
        Math.max(narrow ? 100 : 160, h - top - bottom) / 550,
      );
      const offset = (top - bottom) / 2;
      const center = new maplibregl.MercatorCoordinate(
        cx,
        cy - offset / (scale * 180000),
      ).toLngLat();
      if (m) {
        m.resize();
        m.jumpTo({ center, zoom: Math.log2((scale * 180000) / 512) });
      } else setView({ w, h, x: w / 2, y: h / 2 + offset, scale });
    };
    const obs = new ResizeObserver(() => reset.current());
    obs.observe(el);
    reset.current();
    return () => {
      obs.disconnect();
      m?.remove();
      map.current = null;
    };
  }, [data, compare]);
  const zoom = (v: number) =>
    map.current
      ? map.current.zoomTo(map.current.getZoom() + v)
      : setView((o) => ({
          ...o,
          scale: Math.max(0.16, Math.min(9, o.scale * 2 ** v)),
        }));
  const xy = (p: Point) => {
    const [a, b] = pos(p);
    return { left: view.x + a * view.scale, top: view.y + b * view.scale };
  };
  const visibleSites: Site[] = [
    ...(pins ? data.hospitals : []),
    ...(bases ? data.bases.filter((s) => !s.candidate) : []),
  ];
  if (action && !visibleSites.includes(action.site))
    visibleSites.push(action.site);
  const groups: Site[][] = [];
  const chosen = action?.site;
  for (const s of visibleSites
    .filter((s) => s !== chosen)
    .sort(
      (a, b) => Number(b.status === "capable") - Number(a.status === "capable"),
    )) {
    const p = xy(position(s));
    const nearby = groups.find(([first]) => {
      const q = xy(position(first));
      return (
        Math.hypot(p.left - q.left, p.top - q.top) < (view.w < 500 ? 25 : 32)
      );
    });
    if (nearby) nearby.push(s);
    else groups.push([s]);
  }
  if (chosen) groups.push([chosen]);
  const backdrop = useMemo(
    () =>
      fallback
        ? data.base.features.map(({ geometry: g, properties: p }, i) => {
            const coords = "coordinates" in g ? g.coordinates : [];
            const draw = (a: any): string =>
              typeof a[0]?.[0] === "number" ? path(a) : a.map(draw).join(" ");
            const line = ["river", "road"].includes(p!.kind);
            return (
              <path
                key={i}
                d={draw(coords)}
                fill={line ? "none" : paint[p!.kind]}
                opacity={p!.kind === "district" ? 0.32 : 1}
                stroke={line ? paint[p!.kind] : "none"}
              />
            );
          })
        : null,
    [fallback, data],
  );
  return (
    <div className="mapArea">
      <div
        className="absolute inset-0"
        ref={host}
        aria-label="Sundargarh highway map"
      />
      <div className="gridlines" />
      <svg
        className="overlay"
        width="100%"
        height="100%"
        aria-label="Modelled highway stretches"
        style={{
          pointerEvents: fallback ? "auto" : "none",
          touchAction: "none",
        }}
        onPointerDown={(e) => {
          if (fallback && e.target === e.currentTarget)
            e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (fallback && e.currentTarget.hasPointerCapture(e.pointerId))
            setView((o) => ({
              ...o,
              x: o.x + e.movementX,
              y: o.y + e.movementY,
            }));
        }}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <g pointerEvents="none">{backdrop}</g>
          <path
            d={boundary}
            fill="none"
            stroke="#7895b2"
            strokeWidth="1.3"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={paths.join("")}
            fill="none"
            stroke="#07111d"
            strokeWidth="7"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {lines.map((r, i) => (
            <Fragment key={i}>
              {/* A dark casing per path keeps the opposite carriageway from filling the gaps. */}
              {r.cls === 2 && (
                <path
                  d={r.d}
                  fill="none"
                  stroke="#07111d"
                  strokeWidth={r.active ? 11 : 7}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              <path
                d={r.d}
                className="stretch"
                fill="none"
                stroke={colors[r.cls]}
                strokeWidth={r.active ? 9 : r.cls === 2 ? 4.8 : 3.4}
                strokeDasharray={r.cls === 2 ? "6 4" : undefined}
                strokeLinecap={r.cls === 2 ? "butt" : "round"}
                vectorEffect="non-scaling-stroke"
              />
            </Fragment>
          ))}
          {paths.map((d, i) => (
            <path
              key={i}
              className="hit"
              d={d}
              onClick={() => select(i)}
              vectorEffect="non-scaling-stroke"
            >
              <title>
                {result.rows[i].name} · {minutes(result.rows[i].total)}
              </title>
            </path>
          ))}
        </g>
      </svg>
      {Object.entries(data.places).map(
        ([name, p]) =>
          show.includes(name) && (
            <span
              key={name}
              style={xy(p)}
              className={
                "town " +
                (highlight.includes(name) ? "local " : "") +
                name.split(" ")[0]
              }
            >
              {name === "Sundergarh" ? "Sundargarh" : name}
            </span>
          ),
      )}
      {groups.map((group) => {
        const site = group[0],
          many = group.length > 1;
        const capableCount = group.filter((s) => s.status === "capable").length;
        const label = many
          ? group.length + " nearby sites · " + capableCount + " capable"
          : site.name;
        const type = site.base_status
          ? "base"
          : site.status === "capable"
            ? "yes"
            : site.status === "not_capable"
              ? "no"
              : "unknown";
        return (
          <button
            key={site.id}
            style={{ ...xy(position(site)), transform: "translate(-50%,-50%)" }}
            title={label}
            aria-label={label}
            className={
              "pin " +
              (many ? "cluster" : type) +
              (site === chosen ? " chosen" : "") +
              (many ? " grouped" : "") +
              (site !== chosen && group.every((s) => s.status === "unverified")
                ? " subdued"
                : "") +
              (group.some((s) => s.flagged) ? " flagged" : "")
            }
            onClick={() => (many ? openGroup(group) : openSite(site))}
          >
            {many ? (
              <>
                {group.length}
                {capableCount > 0 && (
                  <i className="yes">
                    <Plus size={11} strokeWidth={4} />
                  </i>
                )}
              </>
            ) : site.base_status ? (
              <Ambulance size={15} />
            ) : site.status === "not_capable" ? (
              <X size={15} />
            ) : (
              <Plus size={16} strokeWidth={4} />
            )}
          </button>
        );
      })}
      <div className="maptools">
        <button
          title="Map layers"
          aria-label="Map layers"
          onClick={() => setLayers(!layers)}
        >
          <Layers />
        </button>
        <div>
          <button aria-label="Zoom in" onClick={() => zoom(1)}>
            <Plus />
          </button>
          <button aria-label="Zoom out" onClick={() => zoom(-1)}>
            <Minus />
          </button>
        </div>
        <button
          aria-label="Fit district"
          title="Fit district"
          onClick={() => reset.current()}
        >
          <Scan />
        </button>
      </div>
      {layers && (
        <div className="layerbox glass">
          <label>
            <input
              type="checkbox"
              checked={pins}
              onChange={() => setPins(!pins)}
            />{" "}
            Hospitals
          </label>
          <label>
            <input
              type="checkbox"
              checked={bases}
              onChange={() => setBases(!bases)}
            />{" "}
            Assumed bases
          </label>
        </div>
      )}
      <div className="credits">
        <a href="https://openfreemap.org/" target="_blank">
          OpenFreeMap
        </a>{" "}
        ·{" "}
        <a href="https://openmaptiles.org/" target="_blank">
          OpenMapTiles
        </a>{" "}
        ·{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank">
          © OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
}
