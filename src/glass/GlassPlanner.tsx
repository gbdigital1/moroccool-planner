import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createScene, type Scene } from "./scene";
import { CITIES, langOf, read, type City } from "./hints";
import { drawWave, listen, quiet } from "./voice";
import type { Spot } from "./PhotoMap";
import { cityAt, closest, loadMap, mapStyle } from "./map-style";
import { AnswerSheet, Icon, ICON, NONE, OptionsSheet, PhrasesSheet, ShareSheet, StorySheet, picked } from "./Sheets";
import { UI, type Words } from "./say";
import type { Speak } from "./speech";
import { clock as time, dayName, keep, kept, route, today as date, wayTo } from "./trip";
import type { Answer, EditOp, Labels, Options, Plan, StoryPart } from "../../shared/plan";
import "./glass.css";

const PhotoMap = lazy(() => import("./PhotoMap"));

export type { Plan };
export type Request = { text: string; photo?: File | null; audio?: Blob | null; plan?: Plan | null; op?: EditOp; options?: Options; day?: number; ask?: boolean; history?: Answer[] };
type Props = {
  logo: string;
  cityPhoto: (c: City) => string;
  mapCredit: string;
  /** Builds or edits a plan, or answers a question about it. Call onStep with short, true progress lines. */
  makePlan: (r: Request, onStep: (line: string) => void) => Promise<Plan | Answer>;
  /** Optional extras: the spoken guide's words and voice, a link to a plan, and a plan that came in through a link. */
  tell?: (p: Plan, day: number) => Promise<StoryPart[] | null>;
  speak?: Speak;
  link?: (p: Plan) => Promise<string>;
  shared?: () => Promise<Plan | null>;
  initialText?: string;
  onText?: (t: string) => void;
};

const EXAMPLES: { text: string; city: City }[] = [
  { text: "Three days in Fes with my family, good food and a hammam", city: "fes" },
  { text: "Four slow days in Marrakech, a riad with a pool", city: "marrakech" },
  { text: "Un week-end à Tanger, vue mer et bons restaurants", city: "tanger" },
  { text: "بغيت يومين فمكناس، المدينة القديمة والماكلة التقليدية", city: "meknes" },
  { text: "Two quiet days in Essaouira, close to the sea", city: "essaouira" },
  { text: "Tres días en Agadir con niños, playa y piscina", city: "agadir" },
];
/** Listing photos come resized from moroccool.com. If that fails, try the original once. */
export function retry(e: { currentTarget: HTMLImageElement }) {
  const img = e.currentTarget, full = new URL(img.src, location.href).searchParams.get("url");
  if (full) img.src = full; else img.style.visibility = "hidden";
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const Star = ({ spin }: { spin?: boolean }) => (
  <svg className={spin ? "star spin" : "star"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <rect x="5.5" y="5.5" width="13" height="13" /><rect x="5.5" y="5.5" width="13" height="13" />
  </svg>
);

function Acts({ s, L, t, busy, onOp, onAsk, keep }: { s: { id: string; name: string; phone?: string; lat?: number | null; lng?: number | null }; L: Labels; t: Words; busy: boolean; onOp: (o: EditOp) => void; onAsk: (q: string) => void; keep?: boolean }) {
  return (
    <div className="acts">
      <button disabled={busy} onClick={() => onOp({ op: "swap", id: s.id })}>{L.swap}</button>
      {!keep && <button disabled={busy} onClick={() => onOp({ op: "remove", id: s.id })}>{L.remove}</button>}
      <button disabled={busy} onClick={() => onAsk(t.askAbout(s.name))}>{t.ask}</button>
      {s.lat != null && <a href={wayTo(s)} target="_blank" rel="noopener noreferrer">{t.route}</a>}
      {s.phone && <a href={`tel:${s.phone}`} dir="ltr" aria-label={`${L.call} ${s.phone}`}>{s.phone}</a>}
    </div>
  );
}

export default function GlassPlanner({ logo, cityPhoto, mapCredit, makePlan, tell, speak, link, shared, initialText = "", onText }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null);
  const box = useRef<HTMLFormElement>(null), field = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  const rec = useRef<{ stop: () => void; cancel: () => void } | null>(null);
  const voice = useRef(quiet()), wave = useRef<HTMLCanvasElement>(null), clock = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState(initialText);
  const [city, setCity] = useState<City>(EXAMPLES[0].city);
  const [demo, setDemo] = useState({ i: 0, n: 0 });
  const [touched, setTouched] = useState(!!initialText);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [past, setPast] = useState<Plan[]>([]);
  const [day, setDay] = useState(0);
  const [lit, setLit] = useState<string | null>(null);
  /** The hotel stands at the top and at the end of the day; its buttons open where it was tapped. */
  const [top, setTop] = useState(false);
  const [note, setNote] = useState("");
  const [tall, setTall] = useState(false);
  const [options, setOptions] = useState<Options>(NONE);
  const [sheet, setSheet] = useState<"options" | "answer" | "story" | "phrases" | "share" | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  /** Cities whose streets arrived because the traveller moved the map there. */
  const [near, setNear] = useState<City[]>([]);
  const [satellite, setSatellite] = useState(true);
  const [old, setOld] = useState<Plan | null>(kept);
  // The plain photo shows until the glass has drawn its first frame, and stays if WebGL is missing.
  const [flat, setFlat] = useState(true);
  const hints = useMemo(() => read(text), [text]);
  const example = EXAMPLES[demo.i], lang = plan?.lang ?? langOf(text), t = UI[lang];

  const go = (url: string, focus?: [number, number]) => {
    const r = box.current?.getBoundingClientRect();
    scene.current?.show(url, focus, r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }).catch(() => {});
  };
  const goCity = (c: City) => {
    setCity(c);
    go(cityPhoto(c), CITIES.find((x) => x.id === c)!.focus);
  };

  useEffect(() => {
    const s = createScene(canvas.current!);
    scene.current = s;
    s?.show(cityPhoto(city), CITIES.find((c) => c.id === city)!.focus).then(() => setFlat(false)).catch(() => {});
    return () => s?.destroy();
  }, []);

  const enter = async (p: Plan) => {
    await Promise.all([...new Set(p.days.map((d) => d.city))].map(loadMap));
    setTouched(true); setTall(false); setDay(0); setPlan(p); goCity(p.city);
  };
  useEffect(() => { shared?.().then((p) => p && enter(p)).catch(() => {}); }, []);
  useEffect(() => { if (plan) { keep(plan); setOld(plan); } }, [plan]);

  // The world follows the words.
  useEffect(() => { if (hints.city && hints.city !== city && !plan) goCity(hints.city); }, [hints.city]);
  useEffect(() => { onText?.(text); }, [text]);
  useEffect(() => { scene.current?.set({ busy, scrim: 0.42 }); }, [busy]);
  // The map opens over the photo; once it covers the screen the photo stops drawing.
  useEffect(() => {
    if (!plan) return scene.current?.set({ paused: false });
    const id = setTimeout(() => scene.current?.set({ paused: true }), 2600);
    return () => clearTimeout(id);
  }, [!!plan]);
  useEffect(() => {
    const el = field.current!;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, plan ? 96 : 190) + "px";
  }, [text, plan]);

  // Examples type themselves until the traveller does anything.
  useEffect(() => {
    if (touched || plan || busy) return;
    if (calm()) { setDemo((d) => ({ ...d, n: 999 })); return; }
    const done = demo.n >= example.text.length;
    const id = setTimeout(() => {
      if (!done) return setDemo((d) => ({ ...d, n: d.n + 1 }));
      const i = (demo.i + 1) % EXAMPLES.length;
      setDemo({ i, n: 0 }); goCity(EXAMPLES[i].city);
    }, done ? 4200 : 38);
    return () => clearTimeout(id);
  }, [demo, touched, plan, busy]);

  const say = (m: string) => { setNote(m); setTimeout(() => setNote((n) => (n === m ? "" : n)), 5000); };

  const L: Labels = { day: "Day", view: "View property", change: "Change anything", stay: "Your stay", swap: "Swap", remove: "Remove", undo: "Undo", call: "Call", back: "Start a new plan", changed: "Plan updated.", breakfast: "Breakfast", brunch: "Brunch", lunch: "Lunch", dinner: "Dinner", sleep: "Sleep", ...plan?.labels };

  function arrive(p: Plan | Answer) {
    if ("text" in p) { const a = { ...p, ask: p.ask || (photo ? t.yourPhoto : t.spoken) }; setAnswers((l) => [...l, a].slice(-6)); setSheet("answer"); setText(""); setPhoto(null); return; }
    if (plan) { setPast((l) => [...l, plan].slice(-20)); say(p.note || L.changed); }
    setSheet((x) => (x === "share" ? x : null));
    setPlan(p); setDay((d) => (plan ? Math.min(d, p.days.length - 1) : 0)); setLit(null); setText(""); setPhoto(null);
  }
  async function tweak(op: EditOp) {
    if (busy) return;
    setBusy(true); setSteps([]); setSheet(null);
    try { arrive(await makePlan({ text: "", plan, op }, (l) => setSteps((s) => [...s, l]))); }
    catch (e) { say((e as Error).message); }
    finally { setBusy(false); }
  }
  /** Rearranges the open day. On the day itself, only what is still ahead moves. */
  const shift = (op: "late" | "rain" | "tired" | "more") => tweak({ op, day, now: today?.date === date() ? time() : undefined });
  async function ask(q: string) {
    if (busy || !plan) return;
    setBusy(true); setSteps([]); setSheet(null); setTall(false);
    try { arrive(await makePlan({ text: q, plan, day, ask: true }, (l) => setSteps((s) => [...s, l]))); }
    catch (e) { say((e as Error).message); }
    finally { setBusy(false); }
  }
  async function submit(audio?: Blob) {
    const words = text.trim() || (plan || audio || photo ? "" : example.text);
    if (busy || (!words && !audio && !photo)) return;
    setTouched(true); if (!plan) setText(words);
    setBusy(true); setSteps([]); setSheet(null); field.current?.blur();
    const c = read(words).city;
    if (c && c !== city) goCity(c);
    try {
      const p = await makePlan({ text: words, photo: photo?.file, audio, plan, day, options, history: answers }, (l) => setSteps((s) => [...s, l]));
      if (!plan) setTall(false);
      arrive(p);
      if (!("text" in p) && p.city !== city && p.city !== c) goCity(p.city);
    } catch (e) {
      say(e instanceof Error && e.message ? e.message : "That didn't work. Please try again.");
    } finally { setBusy(false); }
  }

  async function talk() {
    if (rec.current) return rec.current.stop();
    setTouched(true); setNote(""); setSheet(null);
    try {
      rec.current = await listen({
        move: (v) => {
          voice.current = v;
          box.current?.style.setProperty("--level", v.level.toFixed(3));
        },
        done: (sound) => { rec.current = null; setTalking(false); scene.current?.set({ hold: false }); if (sound) submit(sound); },
      });
      setTalking(true); scene.current?.set({ hold: true });
    } catch {
      say("The microphone isn't available here, so please type instead.");
      field.current?.focus();
    }
  }
  // The ribbons are drawn only while someone is speaking.
  useEffect(() => {
    if (!talking) return;
    const still = calm(), begin = performance.now();
    let raf = 0;
    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      if (wave.current) drawWave(wave.current, voice.current, ms, still);
      if (clock.current) clock.current.textContent = `0:${String(Math.floor((ms - begin) / 1000) % 60).padStart(2, "0")}`;
    };
    raf = requestAnimationFrame(loop);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") rec.current?.cancel(); };
    addEventListener("keydown", esc);
    return () => { cancelAnimationFrame(raf); removeEventListener("keydown", esc); };
  }, [talking]);
  useEffect(() => () => rec.current?.cancel(), []);

  function pick(f?: File) {
    if (!f) return;
    if (!f.type.startsWith("image/") || f.size > 5e6) return say("Please choose a photo under 5 MB.");
    const url = URL.createObjectURL(f);
    setTouched(true); setSheet(null); setPhoto({ file: f, url }); if (!plan) go(url);
  }
  const open = (s: { id: string }) => { setLit(lit === s.id ? null : s.id); if (innerWidth < 1024) setTall(false); };
  function home() { setPlan(null); setPast([]); setLit(null); setText(""); setSteps([]); setSheet(null); setAnswers([]); }

  const today = plan?.days[day];
  const spots: Spot[] = !plan || !today ? [] : [
    ...(today.stay ? [{ ...today.stay, kind: "stay" as const, note: L.stay }] : []),
    // The hotel has its own pin, so sleeping and eating there need no second one.
    ...today.stops.map((s, i) => ({ ...s, n: i + 1, note: `${s.time}. ${s.meal ? `${L[s.meal]}. ` : ""}${s.why}` })).filter((s) => s.kind !== "stay" && !s.place),
  ].filter((s) => s.lat != null && s.lng != null).map((s) => ({ ...s, lat: s.lat!, lng: s.lng! }));
  const at = photo && !plan ? "Your photo" : CITIES.find((c) => c.id === city)!.label;
  return (
    <div className={`gp ${plan ? "has-plan" : ""} ${busy ? "is-busy" : ""} ${flat ? "flat" : ""} ${talking ? "is-talking" : ""} ${sheet ? "has-sheet" : ""}`}
      style={flat ? { backgroundImage: `url(${cityPhoto(city)})` } : undefined}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}>
      <canvas ref={canvas} aria-hidden="true" />

      {plan && !flat && (
        <div className="world">
          <Suspense><PhotoMap spots={spots} selected={today?.stops.find((s) => s.id === lit)?.place ?? lit} onSelect={setLit} style={mapStyle(satellite)} openLabel={L.view} closest={closest(satellite)} onView={(lng, lat, zoom) => { const c = cityAt(lng, lat, zoom); if (c && !near.includes(c)) loadMap(c).then(() => setNear((l) => [...l, c])); }} /></Suspense>
          <p className="credit">{satellite ? "Satellite: ESA WorldCover 2021, CC BY 4.0, adapted. Contains modified Copernicus Sentinel data 2021. " : ""}{mapCredit}</p>
        </div>
      )}

      <header>
        <a className="logo" href="https://moroccool.com" aria-label="Moroccool"><img src={logo} alt="" /></a>
        {plan && <nav>
          <button className="round solid" onClick={() => setSatellite(!satellite)} aria-label={satellite ? t.drawn : t.satellite} title={satellite ? t.drawn : t.satellite}><Icon d={ICON.layers} /></button>
          <button className="round solid" onClick={() => { setSheet(sheet === "share" ? null : "share"); setTall(false); }} aria-label={t.share} title={t.share}><Icon d={ICON.share} /></button>
          <button className="round solid" onClick={home} aria-label={L.back} title={L.back}><Icon d={ICON.back} /></button>
        </nav>}
      </header>

      <main className="stage">
        {sheet === "options" && !plan && <OptionsSheet t={t} dir={lang === "ar" ? "rtl" : "ltr"} value={options} onChange={setOptions} onClose={() => setSheet(null)} />}
        {sheet === "answer" && plan && answers.length > 0 && <AnswerSheet key={answers.length} t={t} plan={plan} answer={answers[answers.length - 1]} speak={speak} onClose={() => setSheet(null)} />}
        {sheet === "story" && plan && <StorySheet key={day} t={t} plan={plan} day={day} speak={speak} tell={tell} onStop={setLit} onClose={() => { setSheet(null); setLit(null); }} />}
        {sheet === "phrases" && plan && <PhrasesSheet t={t} plan={plan} speak={speak} onClose={() => setSheet(null)} />}
        {sheet === "share" && plan && <ShareSheet t={t} plan={plan} link={link} onPlan={setPlan} onClose={() => setSheet(null)} />}
        <h1 aria-hidden={!!plan}>{busy && !plan ? steps[steps.length - 1] ?? "Reading your request" : talking ? "I'm listening." : "Tell us your Morocco."}</h1>
        <form ref={box} className="composer" data-glass="34" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {photo && (
            <figure><img src={photo.url} alt="Your photo" />
              <button type="button" onClick={() => { setPhoto(null); if (!plan) goCity(city); }} aria-label="Remove photo"><Icon d={ICON.close} /></button>
            </figure>
          )}
          <div className="write">
            {talking && <div className="wave" role="status" aria-label="Listening"><canvas ref={wave} aria-hidden="true" /></div>}
            <textarea id="ask" ref={field} rows={1} dir="auto" value={text} maxLength={1000} disabled={busy}
              aria-label={plan ? "Change your plan" : "Describe your trip in any language"}
              placeholder={plan ? L.change : touched ? "Describe your trip, in any language" : ""}
              onFocus={() => setTouched(true)} onChange={(e) => { setTouched(true); setText(e.target.value); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
            {!touched && !text && <p className="ghost" dir="auto" aria-hidden="true">{example.text.slice(0, demo.n)}<i /></p>}
          </div>
          <div className="tools">
            {talking ? <button type="button" className="round" onClick={() => rec.current?.cancel()} aria-label="Cancel"><Icon d={ICON.close} /></button>
            : <button type="button" className="round" onClick={() => file.current?.click()} aria-label={plan ? "Show me what you see: a monument, a menu, a sign" : "Add a photo for the mood"}><Icon d={plan ? ICON.lens : ICON.photo} /></button>}
            {!talking && <button type="button" className="round" onClick={talk} aria-label="Speak"><Icon d={ICON.mic} /></button>}
            {!talking && !plan && <button type="button" className={`round ${picked(options) ? "on" : ""}`} onClick={() => { setTouched(true); setSheet(sheet === "options" ? null : "options"); }} aria-expanded={sheet === "options"} aria-label={picked(options) ? `${t.tune}: ${picked(options)}` : t.tune}><Icon d={ICON.tune} /></button>}
            {talking && <p className="live"><span ref={clock}>0:00</span> Any language</p>}
            <ul className="heard" dir={/[\u0590-\u08ff]/.test(text) ? "rtl" : "ltr"} aria-label="Understood so far">{!plan && hints.words.map((w) => <li key={w}><bdi>{w}</bdi></li>)}</ul>
            <button type={talking ? "button" : "submit"} onClick={talking ? talk : undefined} className="round send" aria-label={talking ? "Send" : plan ? "Change the plan" : "Plan my trip"}>{busy ? <Star spin /> : <Icon d={ICON.up} />}</button>
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </form>
        <p className="note" role="status">{busy && plan ? steps[steps.length - 1] ?? "" : note}{!busy && note && note === (plan?.note || L.changed) && past.length > 0 && <button onClick={() => { setPlan(past[past.length - 1]); setPast(past.slice(0, -1)); setLit(null); setNote(""); setDay(0); }}>{L.undo}</button>}{!plan && !busy && !note && old && !text && <>{UI[old.lang].resume} <bdi>{old.title}</bdi><button onClick={() => enter(old)}>{UI[old.lang].open}</button></>}</p>
      </main>

      {!plan && (
        <nav className="cities" aria-label="Cities">
          {CITIES.map((c) => (
            <button key={c.id} aria-pressed={at === c.label} disabled={busy}
              onClick={() => { setTouched(true); setPhoto(null); const old = hints.city && read(text).words.find((w) => read(w).city === hints.city); setText(old ? text.replace(old, c.label) : text.trim() ? `${text.trim()}, ${c.label}` : `3 days in ${c.label}`); if (c.id !== city) goCity(c.id); }}>
              {c.label}
            </button>
          ))}
        </nav>
      )}

      {plan && today && (
        <section className={tall ? "plan tall" : "plan"} data-glass="34" dir={plan.dir ?? "ltr"} aria-label="Your plan">
          <button className="grab" onClick={() => setTall(!tall)} aria-expanded={tall} aria-label={tall ? "Show less" : "Show more"} />
          <div className="scroll" onScroll={(e) => e.currentTarget.scrollTop > 6 && setTall(true)}>
            <h2>{plan.title}</h2>
            <p className="lead">{plan.summary}</p>
            {today.stay && (
              <button className="stay" aria-pressed={lit === today.stay.id} onClick={() => { setTop(true); open(today.stay!); }}>
                {today.stay.photo && <img src={today.stay.photo} alt="" onError={retry} />}
                <span><b>{today.stay.name}</b><small>{today.stay.why}</small></span>
              </button>
            )}
            {today.stay && lit === today.stay.id && top && <Acts s={today.stay} L={L} t={t} busy={busy} onOp={tweak} onAsk={ask} keep />}
            <div className="days" role="group" aria-label={L.day}>
              {plan.days.map((_, i) => <button key={i} aria-pressed={i === day} onClick={() => { setDay(i); setLit(null); setSheet((x) => (x === "story" ? null : x)); }}>{L.day} {i + 1}</button>)}
            </div>
            <h3>{today.theme}</h3>
            {today.date && <p className="lead date">{dayName(today.date, plan.lang)}</p>}
            <div className="now" role="group" aria-label={`${L.day} ${day + 1}`}>
              <button className="main" onClick={() => { setTall(false); setLit(null); setSheet("story"); }}><Icon d={ICON.play} />{t.listen}</button>
              <button disabled={busy} onClick={() => ask(t.checkAsk(today.date ? `${L.day} ${day + 1} (${dayName(today.date, plan.lang)})` : `${L.day} ${day + 1}`))}>{t.check}</button>
              {(["late", "rain", "tired", "more"] as const).map((k) => <button key={k} disabled={busy} onClick={() => shift(k)}>{t[k]}</button>)}
              {route(today.stops) && <a href={route(today.stops)!} target="_blank" rel="noopener noreferrer">{t.route}</a>}
              <button onClick={() => { setTall(false); setSheet("phrases"); }}>{t.phrases}</button>
            </div>
            <ol key={day}>
              {today.stops.map((s, i) => (
                <li key={s.id} style={{ animationDelay: `${i * 60}ms` }}>
                  <button className="stop" aria-pressed={lit === s.id} onClick={() => { setTop(false); open(s); }}>
                    <time>{s.time}</time>
                    <span>{s.meal && <small className="meal">{L[s.meal]}</small>}<b>{s.name}</b><small>{s.why}</small></span>
                    {s.photo ? <img src={s.photo} alt="" loading="lazy" onError={retry} /> : <em><Star /></em>}
                  </button>
                  {lit === s.id && (s.kind === "stay" ? !top : s.kind !== "free" || !!s.meal) && <Acts s={s} L={L} t={t} busy={busy} onOp={(o) => tweak("id" in o ? { ...o, day } : o)} onAsk={ask} keep={s.kind !== "sight" && s.kind !== "food"} />}
                  {lit === s.id && s.credit && <p className="photo-by" dir="ltr">Photo: <a href={s.credit.source} target="_blank" rel="noopener">{s.credit.by}</a>, <a href={s.credit.licenseUrl} target="_blank" rel="noopener">{s.credit.license}</a></p>}
                  {s.travel && <p>{s.travel}</p>}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}
    </div>
  );
}
