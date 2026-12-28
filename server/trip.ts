// The planner. Gemini may suggest places; this file decides what is allowed, in what order, and when.
import type { City } from "../src/glass/hints";
import type { Credit, Options, Plan, Stay, Stop } from "../shared/plan";
import type { Place } from "./listings";
import { SIGHTS, type Sight } from "./sights";
import sightPhotos from "../shared/sight-photos.json";
import { CITY, W, WISH, type Lang } from "./words";

export type Pace = "slow" | "balanced" | "full";
export type Brief = { lang: Lang; cities: { city: City; days: number }[]; pace: Pace; wishes: string[]; ask: string } & Pick<Options, "who" | "start" | "meals"> & { needs?: string[] };
export type DayPick = { city: City; stay: string | null; theme: string; sights: string[]; /** Meals hold a listing's id, which is the hotel's own id when it serves the meal. A brunch day has no lunch. */ breakfast?: string | null; brunch?: boolean; lunch: string | null; dinner: string | null; late?: number[]; 
  /** Set once the day is under way: the moment, the times of the stops already behind, and after how many sights lunch was (-1 while it is ahead). The sights then keep their order. */
  live?: { at: number; past: number[]; lunch: number } };
export type State = Brief & { title: string; summary: string; why: Record<string, string>; days: DayPick[] };
export type Choice = { title?: string; summary?: string; stays?: string[]; days?: { theme?: string; sights?: string[]; breakfast?: string; lunch?: string; dinner?: string }[]; reasons?: { id: string; why: string }[] };
type Point = { lat: number | null; lng: number | null };

/** Minutes added each time the traveller says they are late. */
const LATE = 45;
const SIGHTS_A_DAY: Record<Pace, number> = { slow: 2, balanced: 3, full: 4 };
const START: Record<Pace, number> = { slow: 600, balanced: 570, full: 510 };
const km = (a: Point, b: Point) => {
  if (a.lat == null || b.lat == null) return null;
  const r = Math.PI / 180, x = (b.lng! - a.lng!) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371 * 1.35;
};
const ride = (a?: Point | null, b?: Point | null, easy = false) => {
  const d = a && b ? km(a, b) : null;
  if (d == null) return null;
  return d < (easy ? 0.6 : 1.4) ? { by: "walk" as const, min: Math.max(2, Math.round(d / 0.075)) } : { by: "taxi" as const, min: Math.round(d / 0.3) + 6 };
};
export const facts = (p: Place) => `${p.type} ${p.tags.join(" ")} ${p.about}`;
const proves = (p: Place, w: string) => w === "riad" ? p.type.toLowerCase() === "riad" : !!WISH[w]?.has.test(facts(p));
const score = (p: Place, wishes: string[]) => wishes.reduce((n, w) => n + (proves(p, w) ? (WISH[w].stay ? 3 : 2) : 0), 0) + (p.lat != null ? 0.5 : 0) + (p.kind === "stay" && serves(p) ? 0.6 : 0) + Math.min(p.tags.length, 10) / 100;
const BREAKFAST = /breakfast|brunch|petit.?d[ée]j|desayuno|فطور/i;
const serves = (p?: Place | null) => !!p && BREAKFAST.test(facts(p));
/** Good for the morning: the listing mentions breakfast, or it is a café. */
const morningOk = (p: Place) => serves(p) || /caf[eé]/i.test(p.type);
const cooks = (p?: Place | null) => !!p && p.kind === "stay" && /restaurant|cuisine marocaine/i.test(p.tags.join(" "));
const dinnerOk = (p: Place) => !/^Café( &|$)/i.test(p.type);

export function shortlist(all: Place[], b: Brief) {
  return b.cities.map(({ city }) => {
    // A hotel far outside the city would turn every day into taxi rides, so distance counts a little.
    const here = SIGHTS.filter((s) => s.city === city), mid = { lat: here.reduce((n, s) => n + s.lat, 0) / here.length, lng: here.reduce((n, s) => n + s.lng, 0) / here.length };
    const value = (p: Place) => score(p, b.wishes) - (p.kind === "stay" ? Math.min(2, (km(mid, p) ?? 5) / 8) : 0);
    const rank = (k: Place["kind"], n: number) => all.filter((p) => p.city === city && p.kind === k).sort((x, y) => value(y) - value(x)).slice(0, n);
    return { city, stays: rank("stay", 10), food: rank("food", 14), sights: SIGHTS.filter((s) => s.city === city) };
  });
}

/** Turns a brief, with or without Gemini's choice, into a complete and valid trip. */
export function compose(all: Place[], b: Brief, c: Choice = {}): State {
  const used = new Set<string>(), days: DayPick[] = [], notes: string[] = [];
  let k = 0;
  shortlist(all, b).forEach((list, ci) => {
    const n = b.cities[ci].days;
    const stay = list.stays.find((p) => c.stays?.includes(p.id)) ?? list.stays[0] ?? null;
    if (stay) for (const w of b.wishes) if (WISH[w]?.stay && !list.stays.some((p) => proves(p, w))) notes.push(W[b.lang].lacks(WISH[w].say[b.lang], CITY[list.city][b.lang]));
    // First keep every valid suggestion, so that filling a gap never takes a place that was chosen for a later day.
    const want = Array.from({ length: n }, () => c.days?.[k++] ?? {});
    const claim = (id: string | undefined, ok: boolean) => (id && ok && !used.has(id) ? (used.add(id), id) : null);
    const food = (id?: string) => list.food.find((p) => p.id === id);
    const got = want.map((d) => ({
      theme: (d.theme ?? "").slice(0, 60),
      sights: [...new Set(d.sights ?? [])].slice(0, SIGHTS_A_DAY[b.pace]).map((id) => claim(id, list.sights.some((s) => s.id === id))).filter((x): x is string => !!x),
      brunch: b.meals === "brunch" || (!b.meals && (b.pace === "slow" || !list.food.length)),
      breakfast: d.breakfast && d.breakfast === stay?.id && serves(stay) ? stay.id : claim(d.breakfast, !!food(d.breakfast) && morningOk(food(d.breakfast)!)),
      lunch: b.meals === "brunch" || (!b.meals && b.pace === "slow") ? null : claim(d.lunch, !!food(d.lunch)), dinner: claim(d.dinner, !!food(d.dinner) && dinnerOk(food(d.dinner)!)),
    }));
    /** Every meal gets a place: when all restaurants are taken, the one visited longest ago comes back. */
    const again = (i: number, today: (string | null)[], ok: (p: Place) => boolean) => {
      const last = (id: string) => days.findLastIndex((x) => [x.breakfast, x.lunch, x.dinner].includes(id)), soon = (id: string) => got.slice(i + 1).some((x) => [x.breakfast, x.lunch, x.dinner].includes(id));
      const p = list.food.filter((x) => ok(x) && !today.includes(x.id)).sort((x, y) => +soon(x.id) - +soon(y.id) || last(x.id) - last(y.id))[0];
      if (p && !notes.includes(W[b.lang].again)) notes.push(W[b.lang].again);
      return p?.id ?? null;
    };
    let left = list.sights.filter((s) => !used.has(s.id)).length;
    got.forEach((d, i) => {
      const near = <T extends Point & { id: string }>(from: Point | null | undefined, l: T[], bonus: (x: T) => number) =>
        l.filter((x) => !used.has(x.id)).map((x) => ({ x, s: (from ? km(from, x) ?? 6 : 3) - bonus(x) })).sort((p, q) => p.s - q.s)[0]?.x;
      const at = () => list.sights.find((s) => s.id === d.sights[d.sights.length - 1]) ?? stay;
      // Share the sights out, so that the last day is not empty.
      const missing = got.slice(i).reduce((t, g) => t + Math.max(0, SIGHTS_A_DAY[b.pace] - g.sights.length), 0);
      let take = Math.min(SIGHTS_A_DAY[b.pace] - d.sights.length, Math.ceil((left * (SIGHTS_A_DAY[b.pace] - d.sights.length)) / Math.max(1, missing)));
      while (take-- > 0) {
        const s = near(at(), list.sights, (x) => b.wishes.filter((w) => WISH[w]?.has.test(x.tags.join(" "))).length * 2 - (x.best === "sunset" && d.sights.some((id) => list.sights.find((y) => y.id === id)!.best === "sunset") ? 50 : 0));
        if (!s) break;
        used.add(s.id); d.sights.push(s.id); left--;
      }
      const first = list.sights.find((s) => s.id === d.sights[0]) ?? stay;
      if (!d.breakfast) {
        // A café is a treat, but never at the cost of a lunch or dinner. Otherwise breakfast is at the hotel.
        const need = got.slice(i).reduce((t, g) => t + +(!g.brunch && !g.lunch) + +!g.dinner, 0), spare = list.food.filter((x) => !used.has(x.id)).length - need;
        const cafe = spare > 0 || !serves(stay) ? near(stay ?? first, list.food.filter((x) => (serves(stay) ? serves(x) && (ride(stay, x)?.min ?? 99) <= 15 : morningOk(x))), (x) => (serves(x) ? 3 : 0) + (dinnerOk(x) ? 0 : 2)) : null;
        if (cafe) used.add(cafe.id);
        d.breakfast = cafe?.id ?? (serves(stay) ? stay!.id : again(i, [d.lunch, d.dinner], morningOk));
      }
      if (!d.lunch && !d.brunch) { const p = near(first, list.food, (x) => score(x, b.wishes) + (dinnerOk(x) ? 0 : 1)); if (p) used.add(p.id); d.lunch = p?.id ?? again(i, [d.breakfast, d.dinner], () => true) ?? (cooks(stay) ? stay!.id : null); }
      if (!d.dinner) { const p = near(at(), list.food.filter(dinnerOk), (x) => score(x, b.wishes)); if (p) used.add(p.id); d.dinner = p?.id ?? again(i, [d.breakfast, d.lunch], dinnerOk) ?? (cooks(stay) ? stay!.id : null); }
      days.push({ city: list.city, stay: stay?.id ?? null, ...d });
    });
  });
  const total = b.cities.reduce((t, x) => t + x.days, 0), names = b.cities.map((x) => CITY[x.city][b.lang]).join(b.lang === "ar" ? " و" : " + ");
  const why: Record<string, string> = {};
  for (const r of c.reasons ?? []) if (typeof r?.why === "string") why[r.id] = r.why.slice(0, 220);
  return { ...b, title: (c.title || W[b.lang].title(total, names)).slice(0, 80), summary: [c.summary || W[b.lang].pace, ...notes].join(" ").slice(0, 400), why, days };
}

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const up = (m: number) => Math.ceil(m / 15) * 15;

/** A free-licence photo with its credit, or the path of a photo Moroccool already owns. */
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const photo = (id: string) => {
  const p = (sightPhotos as Record<string, Credit | string>)[id];
  return typeof p === "string" ? { photo: p } : p && { photo: `/sights/${id}.jpg`, credit: p };
};

/** Works out order, times and travel, and writes the plan the screen shows. */
export function render(all: Place[], s: State): Plan {
  const t = W[s.lang], byId = new Map(all.map((p) => [p.id, p])), sight = new Map(SIGHTS.map((x) => [x.id, x]));
  const why = (p: Place) => {
    if (s.why[p.id]) return s.why[p.id];
    const has = Object.keys(WISH).filter((w) => w !== "riad" && proves(p, w)).slice(0, 3).map((w) => WISH[w].say[s.lang]);
    return has.length ? `${has.join(s.lang === "ar" ? "، " : ", ").replace(/^./, (c) => c.toUpperCase())}.` : t.listing;
  };
  const card = (p: Place): Stay => ({ id: p.id, name: p.name, why: why(p), photo: p.photos[0] && `https://moroccool.com/_next/image?url=${encodeURIComponent(p.photos[0])}&w=828&q=75`, url: p.url, phone: p.phones[0], lat: p.lat, lng: p.lng });
  const easy = !!s.needs?.includes("easy");
  const days = s.days.map((d, i) => {
    const stay = d.stay ? byId.get(d.stay) : null;
    let pool = d.sights.map((id) => sight.get(id)).filter((x): x is Sight => !!x), at: Point | null = stay ?? null;
    const order: Sight[] = [], under = d.live, last = (under ? pool.slice(-1) : pool).filter((x) => x.best === "sunset").slice(-1);
    pool = pool.filter((x) => !last.includes(x));
    if (under) order.push(...pool.splice(0));
    while (pool.length) { pool.sort((a, b) => (at ? km(at, a) ?? 0 : 0) + (a.best === "morning" ? -1 : 0) - ((at ? km(at, b) ?? 0 : 0) + (b.best === "morning" ? -1 : 0))); order.push(pool[0]); at = pool.shift()!; }
    order.push(...last);
    const stops: { stop: Stop; at: Point | null }[] = [];
    let now = START[s.pace], from: Point | null = null, ate = !!d.brunch, count = 0, late = d.late ?? [];
    // Each "running late" pushes back the first stop after that moment. The stops after it follow, and spare time absorbs the rest.
    const push = (m: number) => {
      const was = d.live?.past[stops.length];
      if (was != null) { late = late.filter((x) => x > was); return was; }
      if (d.live) m = Math.max(m, up(d.live.at));
      const due = late.filter((x) => x <= m); late = late.filter((x) => x > m); return m + due.length * LATE;
    };
    const travel = (to: Point | null) => {
      const r = from && to && km(from, to) === 0 ? null : ride(from, to, easy), prev = stops[stops.length - 1];
      if (r && prev) prev.stop.travel = r.by === "walk" ? t.walk(r.min) : t.taxi(r.min);
      return r?.min ?? 0;
    };
    const meal = (id: string | null, time: number, slot: "breakfast" | "lunch" | "dinner") => {
      const p = id ? byId.get(id) : null, home = !!p && p.id === d.stay, morning = slot === "breakfast", long = morning ? (d.brunch ? 90 : 45) : 75;
      const name = morning && d.brunch ? "brunch" : slot, time2 = push(up(Math.max(time, now + travel(p ?? null))));
      stops.push({ at: p ?? null, stop: p ? { ...card(p), ...(home ? { id: `${slot}-${i}`, place: p.id, why: morning ? t.hotelBreakfast : t.hotelMeal } : morning && !serves(p) ? { why: t.askBreakfast } : {}), kind: "food", meal: name, time: clock(time2), minutes: long }
        : { id: `${slot}-${i}`, kind: "free", meal: name, time: clock(time2), name: t.freeMeal, why: t.noMeal } });
      now = time2 + long; if (p?.lat != null) from = p;
    };
    const lunch = () => { ate = true; meal(d.lunch, 750, "lunch"); };
    if (d.breakfast !== undefined) { from = stay ?? null; now = 0; meal(d.breakfast, d.brunch ? 630 : s.pace === "slow" ? 525 : s.pace === "full" ? 465 : 510, "breakfast"); }
    order.forEach((x, j) => {
      const isLate = last.includes(x), begin = up(now + (ride(from, x, easy)?.min ?? 0));
      const back = begin + x.minutes + (ride(x, d.lunch ? byId.get(d.lunch) : null, easy)?.min ?? 0);
      if (!ate && (under && under.lunch >= 0 ? count >= under.lunch : isLate || (count > 0 && back > 840) || count >= (s.pace === "slow" ? 1 : 2))) lunch();
      const time = push(up(Math.max(now + travel(x), isLate ? 1020 : 0, ate && s.pace === "slow" && j === order.length - 1 ? 930 : 0)));
      stops.push({ at: x, stop: { id: x.id, kind: "sight", time: clock(time), minutes: x.minutes, name: x.name, why: s.why[x.id] || t.confirm, ...photo(x.id), lat: x.lat, lng: x.lng } });
      now = time + x.minutes; from = x; count++;
    });
    if (!ate || !order.length) { if (!order.length) { stops.push({ at: null, stop: { id: `rest-${i}`, kind: "free", time: clock(up(Math.max(600, now))), name: t.freeTime, why: t.freeTimeWhy } }); now = Math.max(690, now + 60); } if (!ate) lunch(); }
    meal(d.dinner, 1170, "dinner");
    if (stay) stops.push({ at: stay, stop: { ...card(stay), why: t.sleepWhy, kind: "stay", meal: "sleep", time: clock(up(now + travel(stay))) } });
    return { city: d.city, date: s.start && addDays(s.start, i), theme: d.theme || t.ownPace, stay: stay ? card(stay) : null, stops: stops.map((x) => x.stop) };
  });
  const { day, view, change, stay, swap, remove, undo, call, back, changed, breakfast, brunch, lunch, dinner, sleep } = t;
  return { city: s.days[0].city, title: s.title, summary: s.summary, lang: s.lang, dir: s.lang === "ar" ? "rtl" : "ltr", labels: { day, view, change, stay, swap, remove, undo, call, back, changed, breakfast, brunch, lunch, dinner, sleep }, days, state: s };
}

/** Everything that may replace a stop: same kind, same city, not already in the trip. Best first. */
export function alternatives(all: Place[], s: State, id: string): string[] {
  const used = new Set(s.days.flatMap((d) => [d.stay, d.breakfast, d.lunch, d.dinner, ...d.sights]));
  const x = SIGHTS.find((y) => y.id === id), p = all.find((y) => y.id === id);
  if (x) return SIGHTS.filter((y) => y.city === x.city && !used.has(y.id)).sort((a, b) => km(x, a)! - km(x, b)!).map((y) => y.id);
  if (!p) return [];
  const dinner = s.days.some((d) => d.dinner === id);
  return all.filter((y) => y.city === p.city && y.kind === p.kind && !used.has(y.id) && (!dinner || dinnerOk(y))).sort((a, b) => score(b, s.wishes) - score(a, s.wishes)).map((y) => y.id);
}
export type Op = { op: "swap" | "remove" | "pace" | Live; day?: number; now?: string; id?: string; with?: string; why?: string; pace?: Pace };
type Live = "late" | "rain" | "tired" | "more";
const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
const inside = (x: Sight) => x.tags.some((t) => t === "indoor" || t === "museum");
const open = (x: Sight) => !inside(x) && x.tags.some((t) => /^(garden|square|sea|walk|view|street life|outside|gate|nature|ruins|market)$/.test(t));

/** Rearranges one day while it happens: running late, rain, tired legs, or room for more. */
function live(all: Place[], old: State, op: Live, i: number, now = 0): { state: State; changed: boolean; note: string } {
  const s = structuredClone(old), d = s.days[i], t = W[s.lang], sight = (id: string) => SIGHTS.find((x) => x.id === id)!;
  const no = (note: string) => ({ state: old, changed: false, note }), yes = (note: string) => ({ state: s, changed: true, note });
  const stops = () => render(all, s).days[i].stops, fits = () => {
    const l = stops(), at = (m: string) => mins(l.find((x) => x.meal === m)?.time ?? "00:00");
    return at("lunch") <= 915 && at("dinner") <= 1275;
  };
  /** Sights that have not started yet, last first. A sunset stop is kept as long as possible. */
  const ahead = () => stops().filter((x) => x.kind === "sight" && mins(x.time) >= now).map((x) => sight(x.id)).reverse().sort((a, b) => +(a.best === "sunset") - +(b.best === "sunset"));
  const drop = () => { const x = ahead()[0]; if (x) d.sights = d.sights.filter((id) => id !== x.id); return x; };
  const spare = (from: Sight) => SIGHTS.filter((x) => x.city === d.city && !s.days.some((y) => y.sights.includes(x.id))).sort((a, b) => km(from, a)! - km(from, b)!);
  if (now) {
    const all = stops(), at = all.findIndex((x) => x.meal === "lunch");
    d.sights = all.filter((x) => x.kind === "sight").map((x) => x.id);
    d.live = { at: now, past: all.filter((x) => x.meal !== "sleep").map((x) => mins(x.time)).filter((m) => m < now), lunch: at >= 0 && mins(all[at].time) < now ? all.slice(0, at).filter((x) => x.kind === "sight").length : -1 };
  }
  if (op === "late") {
    const out: string[] = [];
    if ((d.late?.length ?? 0) > 4 || !stops().some((x) => x.meal !== "sleep" && mins(x.time) >= now)) return no(t.lateNo);
    d.late = [...(d.late ?? []), now];
    while (!fits()) { const x = drop(); if (!x) return no(t.lateNo); out.push(x.name); }
    return yes([t.late, out.length ? t.dropped(out.join(", ")) : ""].join(" ").trim());
  }
  if (op === "rain") {
    const wet = ahead().filter(open), dry: string[] = [], stuck: string[] = [], traded: string[] = [];
    if (!wet.length) return no(t.noRain);
    for (const x of wet) {
      const to = spare(x).find(inside);
      if (to) { d.sights = d.sights.map((id) => (id === x.id ? to.id : id)); dry.push(to.name); continue; }
      // Nothing spare indoors: trade with a later day.
      const later = s.days.find((y, j) => j > i && y.city === d.city && y.sights.some((id) => inside(sight(id)))), trade = later?.sights.find((id) => inside(sight(id)));
      if (!later || !trade) { stuck.push(x.name); continue; }
      later.sights = later.sights.map((id) => (id === trade ? x.id : id)); d.sights = d.sights.map((id) => (id === x.id ? trade : id));
      dry.push(sight(trade).name); traded.push(t.traded(x.name, s.days.indexOf(later) + 1));
    }
    const note = [dry.length ? t.dry(dry.join(", ")) : "", ...traded, stuck.length ? t.stillWet(stuck.join(", ")) : ""].filter(Boolean).join(" ");
    return dry.length ? yes(note) : no(note);
  }
  if (op === "tired") { const x = d.sights.length > 1 && drop(); return x ? yes(t.rested(x.name)) : no(t.restNo); }
  const last = sight(d.sights[d.sights.length - 1]) ?? all.find((p) => p.id === d.stay);
  if (d.sights.length < 4) for (const x of spare(last)) {
    const before = d.sights; d.sights = d.live && last && "best" in last && last.best === "sunset" ? [...before.slice(0, -1), x.id, last.id] : [...before, x.id];
    if (fits() && mins(stops().find((y) => y.id === x.id)!.time) >= now) return yes(t.added(x.name));
    d.sights = before;
  }
  return no(t.addNo);
}

/** Applies changes. Anything not named by an operation stays exactly as it was. */
export function apply(all: Place[], old: State, ops: Op[]): { state: State; changed: boolean; note?: string } {
  let s: State = structuredClone(old), changed = false, note: string | undefined;
  for (const o of ops.slice(0, 12)) {
    if (o.op === "late" || o.op === "rain" || o.op === "tired" || o.op === "more") {
      const i = Math.round(Number(o.day));
      if (!s.days[i]) continue;
      const r = live(all, s, o.op, i, /^\d\d:\d\d$/.test(o.now ?? "") ? mins(o.now!) : 0);
      s = r.state; note = r.note; changed ||= r.changed;
      continue;
    }
    if (o.op === "pace" && o.pace && o.pace in START && o.pace !== s.pace) {
      const n = SIGHTS_A_DAY[o.pace], kept: Choice = { title: s.title, summary: s.summary, stays: s.days.map((d) => d.stay ?? ""), days: s.days.map((d) => ({ ...d, sights: d.sights.slice(0, n), breakfast: d.breakfast ?? undefined, lunch: d.lunch ?? undefined, dinner: d.dinner ?? undefined })) };
      const late = s.days.map((d) => d.late);
      s = { ...compose(all, { ...s, pace: o.pace }, kept), title: s.title, summary: s.summary, why: s.why }; changed = true;
      s.days.forEach((d, i) => { if (late[i]) d.late = late[i]; });
      continue;
    }
    // A meal at the hotel, or an empty one, is named by its place in the day. A restaurant can return on another day, so only the day meant changes.
    const slots = ["breakfast", "lunch", "dinner"] as const, named = /^(breakfast|lunch|dinner)-(\d+)$/.exec(o.id ?? "");
    const i = named ? +named[2] : Number.isInteger(o.day) && s.days[o.day!] ? o.day! : s.days.findIndex((x) => slots.some((k) => x[k] === o.id)), day = s.days[i];
    const slot = named ? (named[1] as (typeof slots)[number]) : slots.find((k) => day?.[k] === o.id);
    if (day && slot && (named || o.id !== day.stay)) {
      const today = slots.map((k) => day[k]), used = new Set(s.days.flatMap((x) => slots.map((k) => x[k]))), stay = all.find((p) => p.id === day.stay);
      const can = all.filter((p) => p.city === day.city && p.kind === "food" && !today.includes(p.id) && (slot === "breakfast" ? morningOk(p) : slot === "lunch" || dinnerOk(p)))
        .sort((x, y) => +used.has(x.id) - +used.has(y.id) || (slot === "breakfast" ? +serves(y) - +serves(x) : 0) || score(y, s.wishes) - score(x, s.wishes)).map((p) => p.id);
      if (slot === "breakfast" && serves(stay) && day.breakfast !== stay!.id) can.push(stay!.id);
      const to = o.op === "remove" ? null : o.with && can.includes(o.with) ? o.with : can[0];
      if (to === undefined) continue;
      day[slot] = to; changed = true;
      if (to && o.why && to === o.with) s.why[to] = String(o.why).slice(0, 220);
      continue;
    }
    if (!o.id || !s.days.some((d) => [d.stay, d.breakfast, d.lunch, d.dinner, ...d.sights].includes(o.id!))) continue;
    const can = alternatives(all, s, o.id), to = o.op === "swap" ? (o.with && can.includes(o.with) ? o.with : can[0]) : null;
    if (o.op === "swap" && !to) continue;
    // A stop taken out of a day under way must not hand its time to the next one.
    if (o.op === "remove") s.days.forEach((d, i) => {
      if (!d.live || !d.sights.includes(o.id!)) return;
      const at = render(all, s).days[i].stops.findIndex((x) => x.id === o.id), n = d.sights.indexOf(o.id!);
      d.live = { ...d.live, past: d.live.past.filter((_, k) => k !== at), lunch: n < d.live.lunch ? d.live.lunch - 1 : d.live.lunch };
    });
    const swap = (x: string | null) => (x === o.id ? to : x);
    s.days = s.days.map((d) => ({ ...d, stay: o.op === "swap" ? swap(d.stay) : d.stay, sights: d.sights.map(swap).filter((x): x is string => !!x) }));
    // Meals at the old hotel move to the new one, if its listing mentions them.
    const inn = all.find((p) => p.id === to);
    if (inn?.kind === "stay") for (const d of s.days) for (const k of ["breakfast", "lunch", "dinner"] as const) if (d[k] === o.id) d[k] = (k === "breakfast" ? serves(inn) : cooks(inn)) ? inn.id : null;
    if (to && o.why && to === o.with) s.why[to] = String(o.why).slice(0, 220);
    changed = true;
  }
  return { state: s, changed, note };
}
