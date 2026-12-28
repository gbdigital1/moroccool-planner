import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { BOUNDS } from "./map-style";
import type { Credit } from "../../shared/plan";

export type Spot = { id: string; name: string; note: string; kind: "stay" | "food" | "sight" | "free"; lat: number; lng: number; photo?: string; credit?: Credit; url?: string; n?: number };
type Props = { spots: Spot[]; selected: string | null; onSelect: (id: string | null) => void; style: maplibregl.StyleSpecification; openLabel: string; closest: number; onView?: (lng: number, lat: number, zoom: number) => void };
type Pin = { spot: Spot; root: HTMLElement; body: HTMLElement; stem: HTMLElement; marker: maplibregl.Marker };

const HOUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V19H4ZM10 19v-5h4v5"/></svg>';
const STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="13" height="13"/><rect x="5.5" y="5.5" width="13" height="13" transform="rotate(45 12 12)"/></svg>';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => {
  const e = document.createElement(tag); e.className = cls; e.textContent = text; return e;
};
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function build(spot: Spot, pick: () => void, openLabel: string): Omit<Pin, "marker"> {
  const root = el("div", `pin is-${spot.kind}${spot.photo ? "" : " no-photo"}`);
  const stem = el("i", "pin-stem"), body = el("div", "pin-body"), face = el("button", "pin-face");
  face.type = "button"; face.setAttribute("aria-label", spot.name);
  if (spot.photo) {
    const img = el("img", ""); img.alt = ""; img.draggable = false;
    img.onerror = () => {
      const full = new URL(img.src, location.href).searchParams.get("url");
      if (full) { img.src = full; return; }
      img.remove(); face.insertAdjacentHTML("beforeend", STAR); root.classList.add("no-photo");
    };
    img.src = spot.photo; face.append(img);
  } else face.insertAdjacentHTML("beforeend", STAR);
  const badge = el("span", "pin-badge", spot.n ? String(spot.n) : "");
  if (spot.kind === "stay") badge.innerHTML = HOUSE;
  const info = el("div", "pin-info");
  info.append(el("b", "", spot.name), el("small", "", spot.note));
  if (spot.url) { const a = el("a", "", openLabel); a.href = spot.url; a.target = "_blank"; a.rel = "noopener"; info.append(a); }
  else if (spot.credit) { const a = el("a", "by", `${spot.credit.license} © ${spot.credit.by}`); a.href = spot.credit.source; a.target = "_blank"; a.rel = "noopener"; info.append(a); }
  face.onclick = (e) => { e.stopPropagation(); pick(); };
  info.onclick = (e) => e.stopPropagation();
  body.append(face, info, badge);
  root.append(el("i", "pin-dot"), stem, body);
  return { spot, root, body, stem };
}

export default function PhotoMap({ spots, selected, onSelect, style, openLabel, closest, onView }: Props) {
  const box = useRef<HTMLDivElement>(null), map = useRef<maplibregl.Map | null>(null), pins = useRef<Pin[]>([]);
  const cb = useRef(onSelect); cb.current = onSelect;
  const view = useRef(onView); view.current = onView;
  const sel = useRef(selected); sel.current = selected;

  const wide = () => innerWidth >= 1024;
  const pad = () => wide()
    ? { left: 560, right: 90, top: 150, bottom: Math.min(190, innerHeight * 0.25) }
    : { left: 60, right: 60, top: 160, bottom: Math.round(innerHeight * 0.56) + 56 };

  // Pins that would overlap slide apart; a stem keeps each one tied to its exact place.
  const settle = () => {
    const m = map.current; if (!m) return;
    const at = pins.current.map((p) => { const q = m.project([p.spot.lng, p.spot.lat]); return { x: q.x, y: q.y, dx: 0, dy: 0 }; });
    for (let k = 0; k < 60; k++) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const a = at[i], b = at[j], x = b.x + b.dx - a.x - a.dx, y = b.y + b.dy - a.y - a.dy;
      const ox = (wide() ? 74 : 62) - Math.abs(x), oy = (wide() ? 84 : 70) - Math.abs(y);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) { const s = ((x < 0 ? -1 : 1) * ox) / 2; a.dx -= s; b.dx += s; }
      else { const s = ((y < 0 ? -1 : 1) * oy) / 2; a.dy -= s; b.dy += s; }
    }
    pins.current.forEach((p, i) => {
      const { dx, dy } = at[i], up = dy - 14;
      p.root.style.setProperty("--x", `${dx.toFixed(1)}px`);
      p.root.style.setProperty("--y", `${up.toFixed(1)}px`);
      p.stem.style.height = `${Math.hypot(dx, up).toFixed(1)}px`;
      p.stem.style.transform = `rotate(${Math.atan2(dx, -up).toFixed(3)}rad)`;
    });
  };

  const frame = (first = false) => {
    const m = map.current; if (!m || !spots.length) return;
    const b = new maplibregl.LngLatBounds();
    spots.forEach((s) => b.extend([s.lng, s.lat]));
    m.fitBounds(b, { padding: pad(), maxZoom: closest, pitch: 46, bearing: -14, duration: first || calm() ? 0 : 1500, essential: false });
  };

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style, center: [spots[0]?.lng ?? -7.99, spots[0]?.lat ?? 31.63], zoom: 12, pitch: 46, bearing: -14, minZoom: 6, maxBounds: BOUNDS, maxZoom: 17.5, attributionControl: false });
    map.current = m;
    m.on("click", () => cb.current(null));
    m.on("moveend", () => { settle(); const c = m.getCenter(); view.current?.(c.lng, c.lat, m.getZoom()); });
    m.on("load", order);
    return () => { m.remove(); map.current = null; };
  }, []);

  const order = () => {
    const m = map.current; if (!m || m.getSource("order")) return;
    m.addSource("order", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "order", type: "line", source: "order", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 4, "line-opacity": 0.85, "line-dasharray": [0.01, 2.2] } });
    draw();
  };

  const draw = () => {
    const line = spots.filter((s) => s.kind !== "stay").map((s) => [s.lng, s.lat]);
    (map.current?.getSource("order") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } } as any);
  };
  // A trip can visit several cities, whose maps arrive with later plans.
  const world = Object.keys(style.sources).join();
  const shown = useRef(world);
  useEffect(() => {
    const m = map.current; if (!m || shown.current === world) return;
    shown.current = world;
    m.setStyle(style); m.once("styledata", order);
  }, [world]);
  const near = useRef(closest);
  useEffect(() => { if (near.current !== closest) { near.current = closest; frame(); } }, [closest]);
  const key = spots.map((s) => s.id).join();
  const seen = useRef(false);
  useEffect(() => {
    const m = map.current!;
    pins.current.forEach((p) => p.marker.remove());
    pins.current = spots.map((s, i) => {
      const p = build(s, () => cb.current(sel.current === s.id ? null : s.id), openLabel);
      p.root.style.setProperty("--i", String(i));
      return { ...p, marker: new maplibregl.Marker({ element: p.root, anchor: "center" }).setLngLat([s.lng, s.lat]).addTo(m) };
    });
    draw(); frame(!seen.current); settle(); seen.current = true;
  }, [key]);

  useEffect(() => {
    pins.current.forEach((p) => {
      const on = p.spot.id === selected;
      p.root.classList.toggle("is-open", on);
      p.root.classList.toggle("is-quiet", !!selected && !on);
      p.root.querySelector(".pin-face")!.setAttribute("aria-expanded", String(on));
    });
    const s = spots.find((x) => x.id === selected);
    if (s) map.current?.easeTo({ center: [s.lng, s.lat], // The open card sits above its place, clear of the panel and the composer.
      offset: wide() ? [235, innerHeight * 0.12] : [0, Math.min(306, innerHeight * 0.42) - innerHeight / 2], duration: calm() ? 0 : 900 });
    else if (seen.current && pins.current.length) frame();
  }, [selected]);

  return <div className="map" ref={box} />;
}
