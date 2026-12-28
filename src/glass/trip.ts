// Things a traveller takes away from a plan: a link, a calendar, directions, and the last trip on this device.
import type { Lang, Plan, Stop } from "../../shared/plan";

const shift = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const clock = () => new Date().toTimeString().slice(0, 5);
export const dayName = (date: string, lang: Lang) => new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(date));

/** Gives the trip a first day. The plan itself does not change. */
export const withDate = (p: Plan, start: string): Plan => ({
  ...p, days: p.days.map((d, i) => ({ ...d, date: start ? shift(start, i) : undefined })), state: p.state && { ...(p.state as object), start: start || undefined },
});

export const asText = (p: Plan) => [p.title, ...p.days.map((d, i) => `\n${d.date ? dayName(d.date, p.lang) : `${p.labels?.day ?? "Day"} ${i + 1}`}: ${d.theme}\n${d.stops.map((s) => `${s.time}  ${s.meal && p.labels?.[s.meal] ? `${p.labels[s.meal]}: ` : ""}${s.name}`).join("\n")}`)].join("\n");

const safe = (t: string) => t.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
/** Calendar lines may hold 75 bytes, so longer ones continue on the next line. */
const fold = (l: string) => { const out: string[] = []; let now = "", n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(now); now = " "; n = 1; } now += c; n += b; } return [...out, now].join("\r\n"); };
/** An iCalendar file. Times stay local to Morocco, wherever the phone is. */
export function calendar(p: Plan) {
  const at = (date: string, time: string, add = 0) => { const m = +time.slice(0, 2) * 60 + +time.slice(3) + add; return `${shift(date, Math.floor(m / 1440)).replace(/-/g, "")}T${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`; };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const events = p.days.flatMap((d) => d.date ? d.stops.filter((s) => s.kind !== "free" && s.kind !== "stay").map((s) => ["BEGIN:VEVENT", `UID:${d.date}-${s.id}@moroccool`, `DTSTAMP:${stamp}`, `DTSTART:${at(d.date!, s.time)}`, `DTEND:${at(d.date!, s.time, s.minutes ?? 60)}`,
    `SUMMARY:${safe(s.name)}`, `DESCRIPTION:${safe([s.why, s.url].filter(Boolean).join("\n"))}`, ...(s.lat != null ? [`GEO:${s.lat};${s.lng}`, `LOCATION:${safe(s.name)}`] : []), "END:VEVENT"]) : []);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Moroccool//Planner//EN", "CALSCALE:GREGORIAN", ...events.flat(), "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
export function download(name: string, text: string, type: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

type Spot = Pick<Stop, "lat" | "lng">;
const point = (s: Spot) => `${s.lat},${s.lng}`;
export const wayTo = (s: Spot) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(point(s))}`;
/** The whole day in Google Maps, stop by stop. */
export function route(stops: Stop[]) {
  const l = stops.filter((s) => s.lat != null), mid = l.slice(1, -1).map(point).join("|");
  if (l.length < 2) return l[0] ? wayTo(l[0]) : null;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(point(l[0]))}&destination=${encodeURIComponent(point(l[l.length - 1]))}${mid ? `&waypoints=${encodeURIComponent(mid)}` : ""}`;
}

const through = async (data: BodyInit, s: GenericTransformStream) => new Uint8Array(await new Response(new Response(data).body!.pipeThrough(s as any)).arrayBuffer());
/** Packs a trip into a link. What the traveller wrote or said stays out of it. */
export async function pack(state: unknown) {
  const b = await through(JSON.stringify({ ...(state as object), ask: "" }), new CompressionStream("deflate-raw"));
  return btoa(Array.from(b, (x) => String.fromCharCode(x)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function unpack(s: string) {
  const b = Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await through(b, new DecompressionStream("deflate-raw"))));
}

const KEY = "moroccool-trip";
export const keep = (p: Plan) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private browsing */ } };
export function kept(): Plan | null {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? "null"); return p?.days?.length && p.lang ? p : null; } catch { return null; }
}
