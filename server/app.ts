import express, { type Request, type Response } from "express";
import path from "node:path";
import fs from "node:fs";
import type { Part } from "@google/genai";
import { read, type City } from "../src/glass/hints";
import type { Options, PlanEvent } from "../shared/plan";
import { places } from "./listings";
import { apply, compose, render, type Brief, type Op, type State } from "./trip";
import * as gemini from "./gemini";
import { CITY, W, WISH, langOf, type Lang } from "./words";
import { SIGHTS } from "./sights";

const ELSEWHERE = /chefchaouen|chaouen|ouarzazate|merzouga|dakhla|t[eé]touan|ifrane|zagora|الشفشاون|شفشاون|ورزازات|الداخلة|تطوان|إفران/i;
const LOGO = "https://moroccool.com/_next/static/media/logo.6620aedd.png";
const PHOTO: Record<string, string> = { marrakech: "marrakech_banner.28499332", fes: "fes_banner.4d922966", casablanca: "casablanca.194992fd", rabat: "rabat_banner.1182ecea", tanger: "tanger_banner.4658d3c5", agadir: "agadir_banner.9c31a621", meknes: "meknes_banner.faade765", essaouira: "essaouira_banner.41968f8f" };

const LOOKING: Record<Lang, string> = { en: "Looking it up", fr: "Je vérifie", ar: "أتحقق من ذلك", es: "Lo estoy comprobando" };
// Understood even without AI.
const SAID: Record<string, RegExp> = { late: /\blate\b|en retard|متأخر|مْعَطّل|معطل|tarde/i, rain: /\brain|pleut|pluie|شتا|مطر|llueve|lluvia/i, tired: /tired|fatigu|عيي|تعب|cansad/i };

class Say extends Error {}
const isCity = (c: string): c is City => c in CITY;

const isDate = (x: unknown): x is string => typeof x === "string" && /^20\d\d-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x));
const WHO = ["solo", "couple", "family", "friends"];
/** What was picked on the options sheet. Anything unknown is dropped. */
function options(x: any): Options {
  const l = (v: unknown, ok: (w: string) => boolean) => (Array.isArray(v) ? [...new Set(v)].filter((w): w is string => typeof w === "string" && ok(w)).slice(0, 12) : []);
  return { who: WHO.includes(x?.who) ? x.who : undefined, pace: ["slow", "balanced", "full"].includes(x?.pace) ? x.pace : undefined, start: isDate(x?.start) ? x.start : undefined, meals: ["three", "brunch"].includes(x?.meals) ? x.meals : undefined, wishes: l(x?.wishes, (w) => w in WISH), needs: l(x?.needs, (w) => w === "easy") };
}
/** The sheet wins over what was read from the words. */
const mix = (b: Brief, o: Options): Brief => ({ ...b, who: o.who ?? b.who, pace: o.pace ?? b.pace, start: o.start ?? b.start, meals: o.meals ?? b.meals, needs: o.needs,
  wishes: [...new Set([...b.wishes, ...o.wishes, ...((o.who ?? b.who) === "family" ? ["family"] : [])])] });

function simpleBrief(text: string): Brief {
  const h = read(text), lang = langOf(text), gone = ELSEWHERE.exec(text);
  if (!h.city && gone) throw new Say(W[lang].none(gone[0], `${CITY.fes[lang]} / ${CITY.tanger[lang]}`));
  return { lang, ask: text, pace: /slow|calm|quiet|tranquil|هادئ/i.test(text) ? "slow" : "balanced", cities: [{ city: h.city ?? "marrakech", days: Math.min(10, Math.max(1, h.days ?? 3)) }], wishes: Object.keys(WISH).filter((w) => WISH[w].ask.test(text)) };
}

async function plan(text: string, parts: Part[], send: (e: PlanEvent) => void, o: Options = options(null)) {
  const all = await places();
  let brief: Brief | null = null, language = "", failed = !gemini.ready();
  if (!failed) try {
    const r = await gemini.understand(parts);
    const lang: Lang = r.language === "other" ? "en" : r.language;
    language = r.language === "other" ? `the language of this request: "${r.heard.slice(0, 200)}"` : { en: "English", fr: "French", ar: "Arabic, in Arabic script; use simple Moroccan Darija if the request is in Darija", es: "Spanish" }[r.language];
    let left = 10;
    const cities = r.cities.filter((c) => isCity(c.city)).slice(0, 4).map((c) => { const days = Math.min(left, Math.max(1, Math.round(c.days) || 1)); left -= days; return { city: c.city as City, days }; }).filter((c) => c.days > 0);
    if (!cities.length && r.elsewhere) throw new Say(W[lang].none(r.elsewhere.slice(0, 40), `${CITY.fes[lang]} / ${CITY.tanger[lang]}`));
    brief = { lang, ask: r.heard.slice(0, 1000), pace: r.pace, wishes: r.wishes.filter((w) => w in WISH), who: WHO.includes(r.who) ? (r.who as Options["who"]) : undefined, start: isDate(r.start) ? r.start : undefined, meals: r.meals === "three" || r.meals === "brunch" ? r.meals : undefined, cities: cities.length ? cities : [{ city: "marrakech", days: 3 }] };
  } catch (e) {
    if (e instanceof Say) throw e;
    failed = true; console.error("Gemini could not read the request:", (e as Error).message);
  }
  if (!brief) {
    if (!text) throw new Say("I couldn't listen or look just now. Please type your request.");
    brief = simpleBrief(text);
  }
  const b = mix(brief, o), t = W[b.lang], total = b.cities.reduce((n, c) => n + c.days, 0);
  send({ type: "step", text: t.title(total, b.cities.map((c) => CITY[c.city][b.lang]).join(" + ")) });
  const here = new Set<string>(b.cities.map((c) => c.city));
  send({ type: "step", text: t.choosing(all.filter((p) => here.has(p.city) && p.kind !== "fun").length, SIGHTS.filter((s) => here.has(s.city)).length) });
  let choice = {};
  if (!failed) try { choice = await gemini.choose(all, b, language); } catch (e) { failed = true; console.error("Gemini could not choose places:", (e as Error).message); }
  const state = compose(all, b, failed ? { summary: t.simple } : choice);
  send({ type: "plan", plan: render(all, state) });
}

function checkState(x: any): State {
  const ok = x && typeof x === "object" && x.lang in W && ["slow", "balanced", "full"].includes(x.pace) && Array.isArray(x.days) && x.days.length > 0 && x.days.length <= 10
    && x.days.every((d: any) => d && isCity(d.city) && Array.isArray(d.sights) && d.sights.length <= 4 && (d.late === undefined || (Array.isArray(d.late) && d.late.length <= 5 && d.late.every((m: any) => Number.isFinite(m)))) && (d.live === undefined || (Array.isArray(d.live?.past) && d.live.past.length <= 8 && [d.live.at, d.live.lunch, ...d.live.past].every(Number.isFinite)))) && Array.isArray(x.cities) && x.cities.length > 0 && x.cities.length <= 4 && x.cities.every((c: any) => isCity(c?.city) && c.days >= 1 && c.days <= 10) && Array.isArray(x.wishes) && x.why && typeof x.why === "object";
  if (!ok) throw new Say("This plan could not be changed. Please start a new one.");
  return { ...x, ...options({ ...x, wishes: [] }), pace: x.pace, wishes: x.wishes.filter((w: string) => w in WISH), ask: String(x.ask ?? "").slice(0, 1000), title: String(x.title ?? "").slice(0, 80), summary: String(x.summary ?? "").slice(0, 400) };
}

async function edit(body: any, text: string, parts: Part[], send: (e: PlanEvent) => void) {
  const all = await places(), s = checkState(body.state), t = W[s.lang];
  const show = (r: { state: State; note?: string }) => send({ type: "plan", plan: { ...render(all, r.state), note: r.note } });
  if (body.op) {
    const { op, id, day, now } = body.op;
    if (op === "open") return show({ state: s });
    if (!["swap", "remove", "late", "rain", "tired", "more"].includes(op)) throw new Say("Unknown change.");
    const r = apply(all, s, [{ op, id: String(id), day: day == null ? undefined : Number(day), now: String(now ?? "") }]);
    if (!r.changed) throw new Say(r.note ?? { en: "There is nothing else to swap it with here.", fr: "Rien d'autre à proposer ici.", ar: "لا يوجد بديل آخر هنا.", es: "No hay otra opción aquí." }[s.lang]);
    return show(r);
  }
  const reply = async () => {
    send({ type: "step", text: LOOKING[s.lang] });
    const past = (Array.isArray(body.history) ? body.history : []).slice(-3).map((h: any) => ({ ask: String(h?.ask ?? "").slice(0, 500), text: String(h?.text ?? "").slice(0, 2000) })).filter((h: { text: string }) => h.text);
    const day = Math.min(s.days.length - 1, Math.max(0, Math.round(Number(body.day)) || 0));
    try { send({ type: "answer", answer: { ask: text, ...(await gemini.answer(render(all, s), day, parts, past, String(body.now ?? "").slice(0, 40))) } }); }
    catch (e) { console.error("Gemini could not answer:", (e as Error).message); throw new Say(t.offline); }
  };
  if (body.ask || (body.photo && !text && !body.audio)) { if (!gemini.ready()) throw new Say(t.offline); return reply(); }
  send({ type: "step", text: t.adjusting });
  if (gemini.ready()) {
    let c: gemini.Change | null = null;
    try { c = await gemini.change(all, s, parts); } catch (e) { console.error("Gemini could not change the plan:", (e as Error).message); }
    if (c?.question && !c.ops.length) return reply();
    if (c?.replan && c.request) return plan(c.request.slice(0, 1000), [{ text: c.request.slice(0, 1000) }], send, { who: s.who, start: s.start, meals: s.meals, wishes: [], needs: s.needs ?? [] });
    if (c) {
      const r = apply(all, s, (c.ops as Op[]).map((o) => ({ ...o, day: Number(o.day) - 1 })));
      if (!r.changed) throw new Say(c.reply?.slice(0, 240) || r.note || t.simple);
      return show(r);
    }
  }
  const h = read(text);
  if (h.city || h.days) {
    const cities = [{ city: h.city ?? s.days[0].city, days: Math.min(10, h.days ?? s.days.length) }];
    return send({ type: "plan", plan: render(all, compose(all, { ...s, cities })) });
  }
  for (const [op, re] of Object.entries(SAID)) if (re.test(text)) {
    const r = apply(all, s, [{ op: op as Op["op"], day: Number(body.day) || 0 }]);
    if (r.changed) return show(r);
    if (r.note) throw new Say(r.note);
  }
  if (/slow|calm|less|busy|moins|tranquil|menos|هادئ/i.test(text)) { const r = apply(all, s, [{ op: "pace", pace: "slow" }]); if (r.changed) return send({ type: "plan", plan: render(all, r.state) }); }
  throw new Say(t.offline);
}

const hits = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now(), l = (hits.get(ip) ?? []).filter((x) => now - x < 600e3);
  l.push(now); hits.set(ip, l);
  if (hits.size > 5000) hits.clear();
  return l.length > 60;
}
function media(x: any, kind: "audio" | "image", max: number): Part[] {
  if (!x) return [];
  if (typeof x.data !== "string" || typeof x.type !== "string" || !x.type.startsWith(kind + "/") || x.data.length > max) throw new Say("That file is too large or not supported.");
  return [{ inlineData: { mimeType: x.type.split(";")[0], data: x.data } }];
}

export async function start(root: string, port = Number(process.env.PORT) || 3000) {
  const app = express();
  app.set("trust proxy", 1); app.disable("x-powered-by");
  const route = (work: (body: any, text: string, parts: Part[], send: (e: PlanEvent) => void) => Promise<unknown>) => async (req: Request, res: Response) => {
    res.setHeader("content-type", "application/x-ndjson; charset=utf-8"); res.setHeader("cache-control", "no-store"); res.setHeader("x-accel-buffering", "no");
    const send = (e: PlanEvent) => { res.write(JSON.stringify(e) + "\n"); };
    try {
      if (tooMany(req.ip ?? "")) throw new Say("That's a lot of plans. Please wait a few minutes.");
      const text = String(req.body?.text ?? "").trim().slice(0, 1000);
      const parts = [...media(req.body?.photo, "image", 7e6), ...media(req.body?.audio, "audio", 6e6), ...(text ? [{ text }] : [])];
      if (!parts.length && !req.body?.op) throw new Say("Tell me about your trip first.");
      await work(req.body, text, parts, send);
    } catch (e) {
      if (!(e instanceof Say)) console.error(e);
      send({ type: "error", message: e instanceof Say ? e.message : "Something went wrong. Please try again." });
    }
    res.end();
  };
  const json = express.json({ limit: "14mb" });
  app.post("/api/plan", json, route((b, text, parts, send) => plan(text, parts, send, options(b.options))));
  app.post("/api/edit", json, route(edit));
  // The guide's words for one day, then its voice. The app falls back to plain words and the device's own voice.
  app.post("/api/story", json, async (req, res) => {
    try {
      if (tooMany(req.ip ?? "") || !gemini.ready()) return void res.status(503).end();
      const p = render(await places(), checkState(req.body?.state)), day = Math.min(p.days.length - 1, Math.max(0, Number(req.body?.day) || 0));
      const ids = new Set(["", ...p.days[day].stops.map((x) => x.id)]), { parts } = await gemini.story(p, day);
      res.json(parts.filter((x) => ids.has(x.id) && x.text).slice(0, 8).map((x) => ({ id: x.id, text: x.text.slice(0, 600) })));
    } catch (e) { console.error("Story:", (e as Error).message); res.status(503).end(); }
  });
  const said = new Map<string, Buffer>();
  app.post("/api/speak", json, async (req, res) => {
    const text = String(req.body?.text ?? "").trim().slice(0, 2400), lang = req.body?.lang === "darija" || req.body?.lang in W ? req.body.lang : "en", key = `${lang}:${text}`;
    try {
      let sound = said.get(key);
      if (!sound) {
        if (!text || tooMany(req.ip ?? "") || !gemini.ready()) return void res.status(503).end();
        sound = await gemini.speak(text, lang);
        said.set(key, sound);
        // Sound is large, so only the latest pieces stay in memory.
        for (let size = [...said.values()].reduce((n, b) => n + b.length, 0); size > 40e6;) { const [k, b] = said.entries().next().value!; said.delete(k); size -= b.length; }
      }
      res.type("audio/wav").send(sound);
    } catch (e) { console.error("Voice:", (e as Error).message); res.status(503).end(); }
  });
  app.get("/api/health", async (_q, r) => { try { r.json({ listings: (await places()).length, gemini: gemini.ready() }); } catch { r.status(503).json({ listings: 0, gemini: gemini.ready() }); } });
  // Pictures come from the app's own files, or from moroccool.com if those files did not survive an import.
  const picture = (file: string, url: string) => async (_q: Request, r: Response) => {
    r.setHeader("cache-control", "public, max-age=86400");
    if (fs.existsSync(file) && fs.statSync(file).size > 10000) return r.sendFile(file);
    try {
      const x = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!x.ok) throw new Error(String(x.status));
      r.type(x.headers.get("content-type") ?? "image/webp").send(Buffer.from(await x.arrayBuffer()));
    } catch { r.removeHeader("cache-control"); r.status(502).end(); }
  };
  for (const [c, f] of Object.entries(PHOTO)) app.get(`/api/city-photo/${c}`, picture(path.join(root, "public/photos", `${c}.jpg`), `https://moroccool.com/_next/static/media/${f}.webp`));
  app.get("/api/logo", picture(path.join(root, "public/logo.png"), LOGO));
  app.use("/api", (_q, r) => { r.status(404).json({ error: "Not found" }); });

  if (process.env.NODE_ENV === "production") {
    app.use(express.static(path.join(root, "dist"), { maxAge: "1h" }));
    app.use((_q, r) => { r.sendFile(path.join(root, "dist/index.html")); });
  } else {
    const { createServer } = await import("vite");
    app.use((await createServer({ root, server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== "true" }, appType: "spa" })).middlewares);
  }
  return app.listen(port, "0.0.0.0", () => { console.log(`Moroccool planner on http://localhost:${port}`); places().catch((e) => console.error("Listings:", e.message)); });
}
