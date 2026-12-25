import sites from "./sites.json";
export type Point = [number, number];
export type Road = { path: Point[]; mid: Point; name: string; km: number };
export type Fixture = {
  roads: Road[];
  places: Record<string, Point>;
  base: GeoJSON.FeatureCollection;
};
export type Site = {
  name: string;
  point: Point;
  date: string;
  links: string[];
  source: string;
};
export const hospitals = sites.hospitals as Site[],
  bases = sites.bases as Site[];
export const confirmed = (s: Site) => s.links.every(Boolean);
export const defaults = {
  call: 5,
  scene: 15,
  limit: 60,
  cut: 0,
  trunk: 50,
  primary: 40,
  secondary: 35,
  tertiary: 30,
  other: 20,
  include: false,
};
export type Settings = typeof defaults;
export const colors = ["#2DD4BF", "#F59E0B", "#F43F5E", "#8796a9"];
export const labels = ["Reachable", "Tight", "Beyond", "No route"];
export const fmt = (n: number) => n.toFixed(1);
const distance = ([x, y]: Point, [a, b]: Point) =>
  Math.hypot(
    (x - a) * 111.195 * Math.cos(((y + b) * Math.PI) / 360),
    (y - b) * 111.195,
  );
export const active = bases.filter((s) =>
  /Gurundia|Koida|Hemgir|Baragaon|Kuarmunda|Bisra|Sargipalli/.test(s.name),
);
export type Action = { site: Site; kind: "base" | "upgrade" };
export function coverage(
  roads: Road[],
  settings: Settings,
  mode: number,
  action?: Action,
) {
  const s = settings;
  const from = action?.kind === "base" ? [...active, action.site] : active;
  const to = hospitals.filter(
    (h) => !mode || confirmed(h) || s.include || h === action?.site,
  );
  const sums = [0, 0, 0, 0];
  const rows = roads.map((r) => {
    const nearest = (group: Site[]) =>
      Math.min(...group.map((site) => distance(r.mid, site.point)));
    const drive = (km: number) =>
      (60 / (1 - s.cut / 100)) *
      (Math.min(1, km) / s.other +
        Math.min(2, Math.max(km - 1, 0)) / s.tertiary +
        Math.min(3, Math.max(km - 3, 0)) / s.secondary +
        Math.max(0, km - 6) / (r.name.startsWith("NH") ? s.trunk : s.primary));
    const parts = [s.call, drive(nearest(from)), s.scene, drive(nearest(to))];
    const total = parts.reduce((a, b) => a + b, 0);
    const cls = !Number.isFinite(total)
      ? 3
      : total > s.limit
        ? 2
        : total >= Math.min(45, s.limit * 0.75)
          ? 1
          : 0;
    sums[cls] += r.km;
    return { ...r, parts, total, cls };
  });
  return { rows, sums };
}
export type Result = ReturnType<typeof coverage>;
export function rank(
  roads: Road[],
  s: Settings,
  before: Result,
  kind: Action["kind"],
) {
  const options =
    kind === "base"
      ? bases.filter((b) => !active.includes(b))
      : hospitals.filter((h) => !confirmed(h));
  return options
    .map((site) => {
      const result = coverage(roads, s, 2, { kind, site });
      let km = 0,
        saved = 0;
      result.rows.forEach((row, i) => {
        const prev = before.rows[i];
        if (row.cls < 2 && prev.cls >= 2) km += row.km;
        saved += prev.total - row.total;
      });
      return { site, kind, km, saved };
    })
    .sort((a, b) => b.km - a.km || b.saved - a.saved)
    .slice(0, 5);
}
