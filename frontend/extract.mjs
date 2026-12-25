import fs from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
let items = [],
  places = [],
  refs = new Set();
for (const f of fs.readdirSync("tiles")) {
  if (!/^\d+-\d+\.pbf$/.test(f)) continue;
  let [x, y] = f.split(".")[0].split("-").map(Number);
  let tile = new VectorTile(new Pbf(fs.readFileSync("tiles/" + f)));
  for (const l of [
    "water",
    "waterway",
    "landcover",
    "transportation",
    "transportation_name",
    "place",
  ]) {
    let layer = tile.layers[l];
    for (let i = 0; i < (layer?.length || 0); i++) {
      let feat = layer.feature(i),
        p = feat.properties,
        g = feat.toGeoJSON(x, y, 10).geometry;
      if (l === "place") {
        if (["town", "city"].includes(p.class))
          places.push([p["name:en"] || p.name, g.coordinates]);
        continue;
      }
      if (l === "transportation_name" && p.ref) refs.add(p.ref);
      if (l === "landcover" && !["wood", "forest"].includes(p.class)) continue;
      if (l === "transportation_name" && !p.ref) continue;
      if (l === "transportation" && p.subclass === "rail") continue;
      items.push([l, p.class, p.ref, g, x, y]);
    }
  }
}
console.log(
  items.length,
  places.map((a) => a[0]),
  [...refs].slice(0, 50),
);
fs.writeFileSync("tiles/raw.json", JSON.stringify({ items, places }));

