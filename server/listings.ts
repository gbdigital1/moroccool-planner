// Reads Moroccool's public listings on the server. Emails and other private fields never leave this file.
export type Place = {
  id: string; kind: "stay" | "food" | "fun"; name: string; type: string; city: string;
  address: string; lat: number | null; lng: number | null; tags: string[];
  photos: string[]; about: string; phones: string[]; website: string; url: string;
};
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const phone = (raw: string) => {
  let p = raw.replace(/\(0\)/g, "").replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (/^0\d{9}$/.test(p)) p = "+212" + p.slice(1);
  p = p.replace(/^\+2120/, "+212");
  return /^\+212[5-8]\d{8}$/.test(p) || /^\+(?!212)\d{9,14}$/.test(p) ? p : null;
};
const tag = (t: string) =>
  (t.startsWith("custom_") ? t.replace(/^custom_\d+_/, "").split("|||")[0] : t).replace(/_/g, " ").trim();
export function normalize(r: any, feed: "hotels" | "cafes"): Place {
  const m = /!2d(-?[\d.]+)!3d(-?[\d.]+)/.exec(r.maps ?? "");
  const kind = feed === "hotels" ? "stay" : /attraction/i.test(r.type) ? "fun" : "food";
  return {
    id: r._id, kind, name: clean(r.name), type: clean(r.type), city: clean(r.city).toLowerCase(),
    address: clean(r.location), lat: m ? +m[2] : null, lng: m ? +m[1] : null,
    tags: (r.services ?? []).map(tag).filter(Boolean),
    photos: [r.banner, ...(r.photos ?? [])].filter((u) => /^https:\/\//.test(u ?? "")),
    about: clean(r.description).slice(0, 700),
    phones: clean(r.phone).split(/[|,/]/).map(phone).filter((p): p is string => !!p),
    website: /^https?:\/\//.test(r.website ?? "") ? r.website : "",
    url: `https://moroccool.com/${feed === "hotels" ? "hotels" : "cafes-restaurants"}/${r.slug}`,
  };
}

const API = "https://api.moroccool.com/api/";
let cache: { at: number; places: Place[] } | null = null, running: Promise<Place[]> | null = null;

async function feed(name: "hotels" | "cafes"): Promise<Place[]> {
  const r = await fetch(API + name, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${name} feed answered ${r.status}`);
  const list = await r.json();
  if (!Array.isArray(list)) throw new Error(`${name} feed is not a list`);
  return list.map((x) => normalize(x, name)).filter((p) => p.id && p.name && p.city);
}
/** All listings, refreshed hourly. If a refresh fails, the last good copy is used. */
export async function places(): Promise<Place[]> {
  if (cache && Date.now() - cache.at < 3600e3) return cache.places;
  running ??= Promise.all([feed("hotels"), feed("cafes")])
    .then((l) => { cache = { at: Date.now(), places: l.flat() }; return cache.places; })
    .catch((e) => { if (!cache) throw e; cache.at = Date.now() - 3300e3; console.error("Using the last good listings:", e.message); return cache.places; })
    .finally(() => { running = null; });
  return running;
}
