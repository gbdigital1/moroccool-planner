import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import sightPhotos from "../shared/sight-photos.json";
import type { Credit } from "../shared/plan";
import { normalize, type Place } from "../server/listings";
import { alternatives, apply, compose, render, type Brief, type Pace } from "../server/trip";
import { SIGHTS } from "../server/sights";
import type { City } from "../src/glass/hints";
import { calendar, pack, route, unpack, withDate } from "../src/glass/trip";

const CITIES: City[] = ["marrakech", "fes", "casablanca", "rabat", "tanger", "agadir", "meknes", "essaouira"];
const all: Place[] = CITIES.flatMap((city, c) => {
  const near = SIGHTS.filter((s) => s.city === city);
  const make = (feed: "hotels" | "cafes", i: number) => normalize({ _id: `${city}-${feed}-${i}`, slug: `x${i}`, name: `${feed} ${i}`, city, email: "secret@example.com", phone: "0522 22 32 24",
    type: feed === "hotels" ? "riad" : i === 0 ? "Café" : i === 7 && c === 6 ? "Parc d'Attractions & Loisirs" : "Restaurant", services: i % 2 ? ["Piscine"] : ["terrace"], banner: "https://x.test/a.webp", photos: [],
    maps: i === 3 ? "" : `!2d${near[i % near.length].lng + 0.002}!3d${near[i % near.length].lat}` }, feed);
  return [...[0, 1, 2].map((i) => make("hotels", i)), ...(city === "essaouira" ? [] : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => make("cafes", i)))];
});
const brief = (city: City, days: number, pace: Pace = "balanced", wishes: string[] = []): Brief => ({ lang: "en", ask: "", cities: [{ city, days }], pace, wishes });
const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);

test("every city, length and pace gives a valid timetable", () => {
  for (const city of CITIES) for (const pace of ["slow", "balanced", "full"] as Pace[]) for (const n of [1, 2, 3, 5, 10]) for (const meals of [undefined, "three", "brunch"] as const) {
    const s = compose(all, { ...brief(city, n, pace), meals }), p = render(all, s), at = `${city} ${pace} ${n} ${meals}`;
    assert.equal(p.days.length, n, at);
    const ids = s.days.flatMap((d) => d.sights);
    assert.equal(new Set(ids).size, ids.length, `${at}: repeated sight`);
    for (const d of p.days) {
      let end = 0;
      for (const x of d.stops) {
        const m = mins(x.time);
        assert.ok(m >= end, `${at}: overlap at ${x.name}`);
        end = m + (x.kind === "sight" ? SIGHTS.find((y) => y.id === x.id)!.minutes : x.minutes ?? 0);
      }
      const brunch = meals === "brunch" || (!meals && (pace === "slow" || city === "essaouira"));
      assert.deepEqual(d.stops.flatMap((x) => x.meal ?? []), brunch ? ["brunch", "dinner", "sleep"] : ["breakfast", "lunch", "dinner", "sleep"], at);
      assert.equal(new Set(d.stops.map((x) => x.id)).size, d.stops.length, `${at}: the same place twice in a day`);
      const when = (m: string) => mins(d.stops.find((x) => x.meal === m)!.time);
      assert.ok(d.stops[0].meal && d.stops[d.stops.length - 1].id === d.stay!.id, `${at}: starts with food, ends in bed`);
      if (!brunch) assert.ok(when("lunch") >= 750 && when("lunch") <= 900, `${at}: lunch at ${when("lunch")}`);
      assert.ok(when("dinner") >= 1170 && when("dinner") <= 1275, `${at}: dinner at ${when("dinner")}`);
      if (city !== "essaouira") assert.ok(d.stops.every((x) => x.kind !== "free" || x.id.startsWith("rest-")), `${at}: a meal without a place`);
    }
  }
});
test("invented, repeated and wrong-city ids are dropped", () => {
  const s = compose(all, brief("fes", 2), { stays: ["made-up"], days: [{ sights: ["nope", "mar-bahia", "fes-sbil", "fes-sbil"], lunch: "ghost", dinner: "fes-cafes-0" }, { sights: ["fes-sbil"], lunch: "fes-cafes-2" }], reasons: [] });
  const ids = s.days.flatMap((d) => [d.lunch, d.dinner, ...d.sights]);
  assert.ok(ids.every((id) => !id || all.some((p) => p.id === id && p.city === "fes") || SIGHTS.some((x) => x.id === id && x.city === "fes")));
  assert.equal(ids.filter((x) => x === "fes-sbil").length, 1);
  assert.notEqual(s.days[0].dinner, "fes-cafes-0", "a café is not dinner");
  assert.equal(s.days[1].lunch, "fes-cafes-2", "a valid later choice survives");
});
test("Essaouira has free meals, and missing wishes are said out loud", () => {
  const p = render(all, compose(all, brief("essaouira", 2, "slow", ["hammam"])));
  assert.ok(p.days.every((d) => d.stops.filter((x) => x.kind === "free" && x.meal).length === 2));
  assert.match(p.summary, /No Essaouira listing mentions a hammam/);
});
test("a change leaves every other stop alone, and pace keeps the chosen places", () => {
  const s = compose(all, brief("marrakech", 3)), id = s.days[1].dinner!, r = apply(all, s, [{ op: "swap", id }]);
  assert.ok(r.changed && r.state.days[1].dinner !== id);
  assert.deepEqual({ ...r.state.days[1], dinner: id }, s.days[1]);
  assert.deepEqual(r.state.days[0], s.days[0]);
  assert.ok(!alternatives(all, s, id).includes(s.days[0].dinner!));
  const slow = apply(all, s, [{ op: "pace", pace: "slow" }]).state;
  slow.days.forEach((d, i) => { assert.ok(d.sights.length <= 2); assert.equal(d.dinner, s.days[i].dinner); });
});
test("private emails never survive cleaning", () => { assert.ok(!JSON.stringify(all).includes("@")); });

test("every sight photo has a file, a credit and a free licence", () => {
  for (const [id, c] of Object.entries(sightPhotos as Record<string, Credit | string>)) {
    assert.ok(SIGHTS.some((s) => s.id === id), `${id}: unknown sight`);
    assert.ok(existsSync(new URL(`../public${typeof c === "string" ? c : `/sights/${id}.jpg`}`, import.meta.url)), `${id}: no file`);
    if (typeof c === "string") continue;
    assert.ok(c.by && /^(CC BY(-SA)? \d|CC0|Public domain)/.test(c.license), `${id}: licence`);
    assert.match(c.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  }
});

const pin = (s: ReturnType<typeof compose>, i: number) => render(all, s).days[i].stops;
test("breakfast, hotel meals, and a change to one meal only", () => {
  const inn = normalize({ _id: "inn", slug: "inn", name: "Inn", city: "essaouira", type: "riad", services: ["Petit-déjeuner inclus", "Cuisine Marocaine"], photos: [], maps: "!2d-9.77!3d31.51" }, "hotels");
  const s = compose([...all, inn], brief("essaouira", 2), { stays: ["inn"] }), p = render([...all, inn], s);
  for (const d of p.days) assert.deepEqual(d.stops.filter((x) => x.meal).map((x) => [x.meal, x.place ?? x.id]), [["brunch", "inn"], ["dinner", "inn"], ["sleep", "inn"]]);
  const long = compose(all, { ...brief("fes", 10), meals: "three" }), id = long.days[0].dinner!, r = apply(all, long, [{ op: "swap", id, day: 0 }]);
  assert.notEqual(r.state.days[0].dinner, id);
  assert.deepEqual(r.state.days.slice(1), long.days.slice(1), "the same restaurant on another day stays");
  const gone = apply(all, long, [{ op: "remove", id: "lunch-3" }]);
  assert.equal(gone.state.days[3].lunch, null);
  assert.ok(apply(all, gone.state, [{ op: "swap", id: "lunch-3" }]).state.days[3].lunch, "an empty meal can be filled again");
});
test("running late moves only what is ahead, and still leaves an evening", () => {
  for (const city of CITIES) for (const pace of ["slow", "balanced", "full"] as Pace[]) for (const now of ["", "11:00", "15:30"]) {
    let s = compose(all, brief(city, 2, pace));
    for (let k = 0; k < 6; k++) {
      const before = pin(s, 0), other = pin(s, 1), r = apply(all, s, [{ op: "late", day: 0, now }]), after = pin(r.state, 0), at = `${city} ${pace} ${now} ${k}`;
      assert.deepEqual(pin(r.state, 1), other, `${at}: the other day moved`);
      if (!r.changed) { assert.deepEqual(after, before); break; }
      if (now) assert.deepEqual(after.filter((x) => mins(x.time) < mins(now)).map((x) => [x.id, x.time]), before.filter((x) => mins(x.time) < mins(now)).map((x) => [x.id, x.time]), `${at}: the past moved`);
      assert.ok(mins(after[after.length - 2].time) <= 1275, `${at}: dinner at ${after[after.length - 2].time}`);
      s = r.state;
    }
  }
});
test("once a day is under way, no change touches what has already happened", () => {
  let changed = 0;
  for (const city of CITIES) for (const pace of ["slow", "balanced", "full"] as Pace[]) for (const now of ["11:00", "13:45", "15:00", "17:30"]) for (const ops of [["late"], ["rain"], ["tired"], ["more"], ["late", "rain", "more"], ["tired", "more", "late", "rain"]] as const) {
    let s = compose(all, brief(city, 2, pace));
    for (const op of ops) {
      const past = (l: ReturnType<typeof pin>) => l.filter((x) => mins(x.time) < mins(now)).map((x) => `${x.time} ${x.id}`), before = past(pin(s, 0)), r = apply(all, s, [{ op, day: 0, now }]);
      assert.deepEqual(past(pin(r.state, 0)), before, `${city} ${pace} ${now} ${ops} ${op}`);
      s = r.state; changed += +r.changed;
    }
  }
  assert.ok(changed > 200);
});
test("rain moves outdoor sights indoors, tired removes one, more adds one", () => {
  for (const city of CITIES) for (let i = 0; i < 2; i++) {
    const s = compose(all, brief(city, 2)), n = s.days[i].sights.length;
    const wet = apply(all, s, [{ op: "rain", day: i }]);
    assert.ok(wet.note); assert.equal(wet.state.days[i].sights.length, n);
    for (const id of wet.state.days[i].sights) if (!s.days[i].sights.includes(id)) assert.ok(SIGHTS.find((x) => x.id === id)!.tags.some((t) => t === "indoor" || t === "museum"));
    const rest = apply(all, s, [{ op: "tired", day: i }]);
    assert.equal(rest.state.days[i].sights.length, n > 1 ? n - 1 : n);
    const more = apply(all, rest.state, [{ op: "more", day: i }]);
    if (more.changed) assert.equal(more.state.days[i].sights.length, rest.state.days[i].sights.length + 1);
    const ids = more.state.days.flatMap((d) => d.sights);
    assert.equal(new Set(ids).size, ids.length);
  }
});
test("dates, less walking, calendar, directions and a shared link", async () => {
  const s = compose(all, { ...brief("marrakech", 3), start: "2027-01-30", needs: ["easy"], ask: "my secret wish" }), p = render(all, s);
  assert.deepEqual(p.days.map((d) => d.date), ["2027-01-30", "2027-01-31", "2027-02-01"]);
  for (const d of p.days) for (const x of d.stops) assert.ok(!/(\d+) min on foot/.test(x.travel ?? "") || +/(\d+)/.exec(x.travel!)![1] <= 8);
  const ics = calendar(p), real = p.days.flatMap((d) => d.stops).filter((x) => x.kind !== "free" && x.kind !== "stay");
  assert.equal(ics.match(/BEGIN:VEVENT/g)!.length, real.length);
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  assert.match(ics, /DTSTART:20270201T\d{6}/);
  assert.match(route(p.days[0].stops)!, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=31/);
  const link = await pack(p.state), back = await unpack(link);
  assert.ok(link.length < 6000 && /^[\w-]+$/.test(link));
  assert.deepEqual(back, JSON.parse(JSON.stringify({ ...s, ask: "" })));
  assert.equal(withDate(p, "2027-03-01").days[1].date, "2027-03-02");
});
