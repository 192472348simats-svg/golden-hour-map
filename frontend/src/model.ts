import { useState, useEffect } from "react";
export type Point = [number, number];
type Times = Record<
  | "call"
  | "scene"
  | "cut"
  | "limit"
  | "trunk"
  | "primary"
  | "secondary"
  | "tertiary"
  | "other",
  number
>;
export type Settings = Times & { include: boolean };
export type Site = {
  id: string;
  name: string;
  lon: number;
  lat: number;
  source_date: string;
  source?: string;
  base_status?: string;
  candidate?: boolean;
  snap_m: number;
  flagged: boolean;
  status?: "capable" | "not_capable" | "unverified";
  notes?: string;
  checked_by?: string;
  emergency_24x7?: string;
  ct_scan?: string;
  neurosurgeon?: string;
  emergency_source?: string;
  ct_source?: string;
  neuro_source?: string;
};
type Meta = {
  points: number;
  sampled_km: number;
  defaults: Times;
  osm_dates: Record<string, string>;
  assumed_bases: number;
  unverified: number;
  hospital_counts: { capable: number };
  flagged_ids: string[];
};
type Basemap = {
  places: Record<string, Point>;
  base: GeoJSON.FeatureCollection;
};
export type Dataset = Basemap & {
  meta: Meta;
  hospitals: Site[];
  bases: Site[];
  sites: Map<string, Site>;
  defaults: Settings;
};
export const colors = ["#2DD4BF", "#F59E0B", "#F43F5E", "#8796a9"];
export const labels = ["Reachable", "Tight", "Beyond", "No route"];
const classes = ["reachable", "tight", "beyond", "no_route"];
export const fmt = (n: number) => n.toFixed(1);
export const minutes = (n: number | null) =>
  n === null ? "No route" : fmt(n) + " min";
export const position = (s: Site): Point => [s.lon, s.lat];
export type Action = { site: Site; km: number; saved: number };
type Segment = {
  id: number;
  geometry: { coordinates: Point[] };
  properties: {
    midpoint: Point;
    km: number;
    ref: string;
    highway: string;
    osmid: number;
    base_id: string | null;
    hospital_id: string | null;
    classification: string;
    total: number | null;
    breakdown: {
      call_and_dispatch: number;
      ambulance_to_crash: number | null;
      time_at_scene: number;
      crash_to_hospital: number | null;
    };
  };
};
type Coverage = { features: Segment[]; km_by_class: Record<string, number> };
type Option = { id: string; newly_within_km: number; minutes_saved: number };
type Rankings = { ambulances: Option[]; upgrades: Option[] };

async function get<T>(
  path: string,
  signal: AbortSignal,
  body?: string,
): Promise<T> {
  const response = await fetch(path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    ...(body
      ? {
          method: "POST",
          body,
          headers: { "Content-Type": "application/json" },
        }
      : {}),
  });
  if (!response.ok) throw Error(path + " returned " + response.status);
  return response.json();
}
export async function bootstrap(signal: AbortSignal): Promise<Dataset> {
  const [map, meta, records] = await Promise.all([
    get<Basemap>("/basemap.json", signal),
    get<Meta>("/api/meta", signal),
    get<{ hospitals: Site[]; bases: Site[] }>("/api/facilities", signal),
  ]);
  if (
    !map.base.features.length ||
    !meta.points ||
    !records.hospitals.length ||
    !records.bases.length
  )
    throw Error("Missing planning data");
  const sites = new Map(
    [...records.hospitals, ...records.bases].map((s) => [s.id, s]),
  );
  return {
    ...map,
    meta,
    ...records,
    sites,
    defaults: { ...meta.defaults, include: false },
  };
}
function readCoverage(c: Coverage, data: Dataset) {
  const sums = classes.map((k) => c.km_by_class[k]);
  if (
    c.features.length !== data.meta.points ||
    !sums.every(Number.isFinite) ||
    Math.abs(sums.reduce((a, b) => a + b, 0) - data.meta.sampled_km) > 0.001
  )
    throw Error("Incomplete coverage");
  const rows = c.features.map(({ id, properties: p, geometry }) => {
    const b = p.breakdown,
      cls = classes.indexOf(p.classification);
    if (!p.midpoint || cls < 0 || !geometry.coordinates.length)
      throw Error("Invalid stretch");
    return {
      id,
      mid: p.midpoint,
      path: geometry.coordinates,
      km: p.km,
      name: p.ref || p.highway.replace("_", " ") + " road",
      osmid: p.osmid,
      cls,
      total: p.total,
      parts: [
        b.call_and_dispatch,
        b.ambulance_to_crash,
        b.time_at_scene,
        b.crash_to_hospital,
      ],
      base: p.base_id ? data.sites.get(p.base_id) : undefined,
      hospital: p.hospital_id ? data.sites.get(p.hospital_id) : undefined,
    };
  });
  return { rows, sums };
}
export type Result = ReturnType<typeof readCoverage>;
function useRequest<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [last, save] = useState<{ key: string; value: T }>();
  const [failure, fail] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key || last?.key === key) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        load(controller.signal)
          .then((value) => {
            if (!controller.signal.aborted) {
              save({ key, value });
              fail("");
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) fail(key);
          });
      },
      last ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, attempt]);
  return {
    value: last?.value,
    pending: !!key && last?.key !== key,
    error: !!key && failure === key,
    retry: () => {
      fail("");
      retry((a) => a + 1);
    },
  };
}
export function useScenario(
  data: Dataset,
  mode: number,
  s: Settings,
  kind: number,
  indices: number[],
  after: boolean,
) {
  const { include, ...settings } = s;
  const query = {
    mode: mode === 0 ? "any" : "capable",
    settings,
    include_unverified: include,
  };
  const baseKey = JSON.stringify(query);
  const ranking = useRequest(mode === 2 ? baseKey : "", async (signal) => {
    const r = await get<Rankings>("/api/recommend", signal, baseKey);
    return [r.ambulances, r.upgrades].map((options) =>
      options.map((o) => {
        const site = data.sites.get(o.id);
        if (!site) throw Error("Missing facility");
        return { site, km: o.newly_within_km, saved: o.minutes_saved };
      }),
    );
  });
  const ranked = ranking.pending ? [] : (ranking.value ?? []);
  const choice = ranked[kind]?.[indices[kind]];
  const action = mode === 2 && after ? choice : undefined;
  const scenario = action
    ? {
        ...query,
        [kind === 0 ? "added_bases" : "upgraded_hospitals"]: [action.site.id],
      }
    : query;
  const key = JSON.stringify(scenario);
  const coverage = useRequest(key, async (signal) =>
    readCoverage(await get<Coverage>("/api/coverage", signal, key), data),
  );
  // Compare the same destination rule and intervention at the second audited profile.
  const fastKey = JSON.stringify({
    ...scenario,
    settings: {
      ...settings,
      trunk: 65,
      primary: 55,
      secondary: 45,
      tertiary: 40,
      other: 30,
    },
  });
  const fast = useRequest(
    coverage.pending || key === fastKey ? "" : fastKey,
    async (signal) => {
      const response = await get<Coverage>("/api/coverage", signal, fastKey);
      const km = response.km_by_class.beyond;
      if (!Number.isFinite(km)) throw Error("Missing faster profile");
      return km;
    },
  );
  return {
    fastKm:
      key === fastKey
        ? coverage.value?.sums[2]
        : fast.pending
          ? undefined
          : fast.value,
    fastError: fast.error,
    ranked,
    action,
    choice,
    result: coverage.value,
    pending: coverage.pending,
    error: coverage.error || ranking.error,
    retry: () => {
      coverage.retry();
      ranking.retry();
    },
  };
}
