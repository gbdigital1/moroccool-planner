import type { StyleSpecification } from "maplibre-gl";
import { CITIES, type City } from "./hints";

// The city maps are part of the app, so no outside map service or key is needed. No boundaries are drawn.
export const NIGHT = { land: "#1b2a24", green: "#21452f", water: "#11414f", minor: "#3a4c43", mid: "#6b6549", major: "#b89a55" };
/** The satellite pictures of the cities, 10 metres per dot: west, north, east, south. All of Morocco lies around them, a little coarser. */
const SKY: Record<City, [number, number, number, number]> = {
  meknes: [-5.69238, 34.1589, -5.41088, 33.72009],
  agadir: [-9.70998, 30.5142, -9.3887, 30.28618],
  casablanca: [-7.7654, 33.66712, -7.48358, 33.44241],
  marrakech: [-8.15536, 31.76095, -7.84313, 31.39431],
  essaouira: [-9.82265, 31.6, -9.61592, 31.33909],
  fes: [-5.13278, 34.1548, -4.83351, 33.75488],
  rabat: [-7.0212, 34.1165, -6.7253, 33.84285],
  tanger: [-5.99332, 35.8746, -5.59951, 35.67414],
};
const REGION: [number, number, number, number] = [-20, 50, 16, 10];
/** How far the map can be moved. The pictures reach further on every side, so no edge ever shows. */
export const BOUNDS: [[number, number], [number, number]] = [[-18.5, 20], [1.5, 38.5]];
/** The city in the middle of the screen, once the traveller is close enough to want its streets. */
export const cityAt = (lng: number, lat: number, zoom: number) =>
  zoom < 9.5 ? undefined : CITIES.find(({ id }) => { const [w, n, e, s] = SKY[id]; return lng > w - 0.1 && lng < e + 0.1 && lat < n + 0.1 && lat > s - 0.1; })?.id;
// Optional: a paid provider's sharper pictures, as a {z}/{x}/{y} address. See the README.
const SHARP = (import.meta as any).env?.VITE_SATELLITE_TILES as string | undefined;
/** How close the map goes by itself. The free pictures show 10 metres per dot, so they stay a little further out. */
export const closest = (satellite: boolean) => (satellite && !SHARP ? 14.3 : 15.4);
const maps: Partial<Record<City, any>> = {};
export const loadMap = (c: City): Promise<void> => maps[c] ? Promise.resolve()
  : fetch(`map/${c}.json`).then((r) => r.json()).then((m) => { maps[c] = m; }).catch(() => {});

export function mapStyle(satellite = true): StyleSpecification {
  const sources: any = {}, layers: any[] = [{ id: "land", type: "background", paint: { "background-color": satellite ? "#0d3a4c" : NIGHT.land } }], streets: any[] = [], sky: any[] = [];
  const file = (f: string) => new URL("satellite/", document.baseURI).href + f, corners = ([w, n, e, s]: number[]) => [[w, n], [e, n], [e, s], [w, s]];
  const picture = (id: string) => ({ id, type: "raster", source: id, paint: { "raster-fade-duration": 300, "raster-brightness-max": 0.84, "raster-saturation": 0.18, "raster-contrast": 0.08 } });
  const road = (c: City, k: string, color: string, a: number, b: number, seen: [number, number]) => ({
    id: `${c}-${k}`, type: "line", source: c, filter: ["==", ["get", "k"], k], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 11, a, 17, b], // Streets grow clearer up close, where a satellite picture turns soft.
      "line-opacity": satellite && !SHARP ? ["interpolate", ["linear"], ["zoom"], 8.5, 0, 11, seen[0], 12.5, seen[0], 15.5, seen[1]] : satellite ? seen[0] : 1 },
  });
  for (const { id: c } of CITIES) if (maps[c]) {
    sources[c] = { type: "geojson", data: maps[c] };
    if (satellite) { sources[`${c}-sky`] = { type: "image", url: file(`${c}.webp`), coordinates: corners(SKY[c]) }; sky.push(picture(`${c}-sky`)); }
    layers.push(
      { id: `${c}-g`, type: "fill", source: c, filter: ["==", ["get", "k"], "g"], paint: { "fill-color": NIGHT.green } },
      { id: `${c}-w`, type: "fill", source: c, filter: ["==", ["get", "k"], "w"], paint: { "fill-color": NIGHT.water } });
    streets.push(road(c, "c", satellite ? "#fff" : NIGHT.minor, 0.4, 7, [0.08, 0.3]), road(c, "b", satellite ? "#fff" : NIGHT.mid, 0.8, 11, [0.14, 0.38]), road(c, "a", satellite ? "#ffd98a" : NIGHT.major, 1.4, 15, [0.4, 0.62]));
  }
  // The pictures lie over the drawn land and under the streets, so a missing picture still leaves a map.
  if (satellite) {
    sources.region = { type: "image", url: file("region.webp"), coordinates: corners(REGION) };
    sources.country = { type: "raster", tiles: [file("6/{x}/{y}.webp")], tileSize: 1024, minzoom: 6, maxzoom: 6, bounds: [-22.4, 17, 0, 40.9] };
    sources.north = { type: "raster", tiles: [file("8/{x}/{y}.webp")], tileSize: 1024, minzoom: 8, maxzoom: 8, bounds: [-11.24, 28.31, -1.41, 36.59] };
    layers.push(picture("region"), picture("country"), picture("north"), ...sky);
  }
  if (satellite && SHARP) {
    sources.sharp = { type: "raster", tiles: [SHARP], tileSize: 256, maxzoom: 18 };
    layers.push({ id: "sharp", type: "raster", source: "sharp", minzoom: 6 });
  }
  layers.push(...streets);
  return { version: 8, sources, layers } as StyleSpecification;
}
