import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Answer, Lang, Options, Plan, StoryPart } from "../../shared/plan";
import { PHRASES, type Words } from "./say";
import { read, type Speak, type Voice } from "./speech";
import { asText, calendar, download, today, withDate } from "./trip";

export const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const ICON = {
  up: "M12 19V5M5.5 11.5 12 5l6.5 6.5",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3",
  photo: "M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5ZM4.5 17l4.7-4.7 3.3 3.3 2.5-2.5 4.5 4.5M15 9.2h.01",
  lens: "M4 8.5V6.5A2.5 2.5 0 0 1 6.5 4h2M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  tune: "M4 8h9M17 8h3M4 16h3M11 16h9M15 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  close: "M6 6l12 12M18 6 6 18",
  back: "M15 5l-7 7 7 7",
  share: "M12 15V4M8 7.5 12 3.5l4 4M6 11.5v6A2.5 2.5 0 0 0 8.5 20h7a2.5 2.5 0 0 0 2.5-2.5v-6",
  layers: "M12 4 3.5 8.5 12 13l8.5-4.5ZM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5",
  play: "M8 5.5v13l10.5-6.5Z",
  pause: "M9 6v12M15 6v12",
};

function Sheet({ title, onClose, dir, className = "", close, top, children }: { title: string; top?: ReactNode; onClose: () => void; dir?: "ltr" | "rtl"; className?: string; close: string; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", esc);
    return () => { removeEventListener("keydown", esc); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <section ref={box} tabIndex={-1} className={`sheet ${className}`} data-glass="34" dir={dir ?? "ltr"} aria-label={title}>
      <div className="sheet-top"><h2 dir="auto">{title}</h2>{top}<button type="button" className="round" onClick={onClose} aria-label={close}><Icon d={ICON.close} /></button></div>
      {children}
    </section>
  );
}

const LOVE = ["moroccan", "history", "nature", "quiet", "terrace", "sea", "pool", "hammam", "riad"] as const;
export const NONE: Options = { wishes: [], needs: [] };
export const picked = (o: Options) => +!!o.who + +!!o.pace + +!!o.start + +!!o.meals + o.wishes.length + o.needs.length;

export function OptionsSheet({ t, dir, value, onChange, onClose }: { t: Words; dir: "ltr" | "rtl"; value: Options; onChange: (o: Options) => void; onClose: () => void }) {
  const chip = (label: string, on: boolean, act: () => void) => <button key={label} type="button" aria-pressed={on} onClick={act}>{label}</button>;
  const flip = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  return (
    <Sheet title={t.tune} onClose={onClose} dir={dir} close={t.close} className="options"
      top={picked(value) > 0 && <button type="button" className="pill" onClick={() => onChange(NONE)}>{t.clear}</button>}>
      <div className="sheet-body">
        <div role="group" aria-label={t.who}><h3>{t.who}</h3><p className="chips">{(["solo", "couple", "family", "friends"] as const).map((w) => chip(t[w], value.who === w, () => onChange({ ...value, who: value.who === w ? undefined : w })))}</p></div>
        <div role="group" aria-label={t.pace}><h3>{t.pace}</h3><p className="chips">{(["slow", "balanced", "full"] as const).map((w) => chip(t[w], value.pace === w, () => onChange({ ...value, pace: value.pace === w ? undefined : w })))}</p></div>
        <div role="group" aria-label={t.meals}><h3>{t.meals}</h3><p className="chips">{(["three", "brunch"] as const).map((w) => chip(t[w], value.meals === w, () => onChange({ ...value, meals: value.meals === w ? undefined : w })))}</p></div>
        <div><h3><label htmlFor="first-day">{t.when}</label></h3><p className="chips"><input id="first-day" type="date" min={today()} value={value.start ?? ""} onChange={(e) => onChange({ ...value, start: e.target.value || undefined })} /></p></div>
        <div className="wide" role="group" aria-label={t.love}><h3>{t.love}</h3><p className="chips">{LOVE.map((w) => chip(t[w], value.wishes.includes(w), () => onChange({ ...value, wishes: flip(value.wishes, w) })))}{chip(t.vegetarian, value.wishes.includes("vegetarian"), () => onChange({ ...value, wishes: flip(value.wishes, "vegetarian") }))}{chip(t.easy, value.needs.includes("easy"), () => onChange({ ...value, needs: flip(value.needs, "easy") }))}</p></div>
      </div>
    </Sheet>
  );
}

/** Plays one piece of text at a time and stops when the sheet closes. */
function useVoice(speak?: Speak) {
  const now = useRef<Voice | null>(null), turn = useRef(0);
  const [state, setState] = useState<"" | "loading" | "playing" | "paused" | "done" | "silent">("");
  const [part, setPart] = useState(-1), [mute, setMute] = useState(false);
  const stop = () => { turn.current++; now.current?.stop(); now.current = null; };
  useEffect(() => stop, []);
  const start = async (parts: StoryPart[], lang: Lang | "darija") => {
    stop();
    const me = turn.current;
    setState("loading"); setPart(-1);
    const v = await read(parts, lang, speak, { part: (i) => me === turn.current && setPart(i), state: (s) => { if (me === turn.current) { setState(s); if (s === "silent") setMute(true); } } }, () => me !== turn.current);
    if (me === turn.current) now.current = v; else v?.stop();
  };
  return { state, part, mute, start, toggle: () => (state === "playing" ? now.current?.pause() : now.current?.play()) };
}

export function AnswerSheet({ t, plan, answer, speak, onClose }: { t: Words; plan: Plan; answer: Answer; speak?: Speak; onClose: () => void }) {
  const voice = useVoice(speak), live = voice.state === "playing";
  return (
    <Sheet title={answer.ask || t.spoken} onClose={onClose} dir={plan.dir} close={t.close} className="answer">
      <div className="sheet-body" aria-live="polite">
        <p className="say" dir="auto">{answer.text}</p>
        <p className="proof">{answer.sources.length ? t.web : t.noWeb}</p>
        {answer.sources.length > 0 && <p className="chips">{answer.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"><bdi>{s.title}</bdi></a>)}</p>}
        {/* Google asks for this block to be shown, unchanged, with every answer that used its search. */}
        {answer.search && <iframe title="Google Search" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={answer.search} />}
      </div>
      <footer><button type="button" className="pill" disabled={voice.state === "loading"} onClick={() => (live || voice.state === "paused" ? voice.toggle() : voice.start([{ id: "", text: answer.text }], plan.lang))}><Icon d={live ? ICON.pause : ICON.play} />{voice.state === "loading" ? t.preparing : live ? t.pause : t.listen}</button>
        {voice.state === "silent" && <small>{t.noVoice}</small>}</footer>
    </Sheet>
  );
}

/** The day told aloud. The map visits each stop while its part is read. */
export function StorySheet({ t, plan, day, speak, tell, onStop, onClose }: { t: Words; plan: Plan; day: number; speak?: Speak; tell?: (p: Plan, day: number) => Promise<StoryPart[] | null>; onStop: (id: string | null) => void; onClose: () => void }) {
  const voice = useVoice(speak), [parts, setParts] = useState<StoryPart[]>([]);
  const d = plan.days[day], now = parts[Math.max(0, voice.part)];
  useEffect(() => {
    let live = true;
    (async () => {
      const told = await tell?.(plan, day).catch(() => null);
      if (!live) return;
      const l = told?.length ? told : [{ id: "", text: `${d.theme}.` }, ...d.stops.map((s) => ({ id: s.id, text: `${s.time}. ${s.meal && plan.labels?.[s.meal] ? `${plan.labels[s.meal]}: ` : ""}${s.name}. ${s.why}` }))];
      setParts(l); voice.start(l, plan.lang);
    })();
    return () => { live = false; };
  }, []);
  useEffect(() => { if (voice.part >= 0) onStop(parts[voice.part]?.id || null); }, [voice.part]);
  const ready = voice.state === "playing" || voice.state === "paused" || voice.state === "done";
  return (
    <Sheet title={`${plan.labels?.day ?? "Day"} ${day + 1}. ${d.theme}`} onClose={onClose} dir={plan.dir} close={t.close} className="story">
      <div className="sheet-body row">
        <button type="button" className="round solid" disabled={!ready} onClick={voice.toggle} aria-label={voice.state === "playing" ? t.pause : t.play}><Icon d={voice.state === "playing" ? ICON.pause : ICON.play} /></button>
        <p className="say" key={voice.part}>{ready && now ? `${voice.mute && voice.part <= 0 ? `${t.noVoice} ` : ""}${now.text}` : t.preparing}</p>
      </div>
      <i className="line" style={{ transform: `scaleX(${parts.length ? (voice.state === "done" ? 1 : Math.max(0, voice.part + 1) / parts.length) : 0})` }} />
    </Sheet>
  );
}

export function PhrasesSheet({ t, plan, speak, onClose }: { t: Words; plan: Plan; speak?: Speak; onClose: () => void }) {
  const voice = useVoice(speak), [on, setOn] = useState(-1);
  return (
    <Sheet title={t.phrases} onClose={onClose} dir={plan.dir} close={t.close} className="phrases">
      <div className="sheet-body">
        <p className="proof" role="status">{voice.state === "silent" ? t.noVoice : voice.state === "loading" ? t.preparing : t.hello}</p>
        <ul>{PHRASES.map((p, i) => (
          <li key={p.say}><button type="button" aria-pressed={on === i && voice.state === "playing"} onClick={() => { setOn(i); voice.start([{ id: "", text: p.ar }], "darija"); }}>
            <span><b>{p.mean[plan.lang]}</b><small dir="ltr">{p.say}</small></span><span lang="ar-MA" dir="rtl">{p.ar}</span>
          </button></li>))}</ul>
      </div>
    </Sheet>
  );
}

export function ShareSheet({ t, plan, link, onPlan, onClose }: { t: Words; plan: Plan; link?: (p: Plan) => Promise<string>; onPlan: (p: Plan) => void; onClose: () => void }) {
  const [url, setUrl] = useState(""), [said, setSaid] = useState("");
  const start = plan.days[0].date ?? "";
  useEffect(() => { let live = true; link?.(plan).then((u) => live && setUrl(u)).catch(() => {}); return () => { live = false; }; }, [plan]);
  const text = url ? `${plan.title}\n${url}` : asText(plan);
  const copy = async () => { try { await navigator.clipboard.writeText(url || text); setSaid(t.copied); } catch { setSaid(url || text); } };
  return (
    <Sheet title={t.share} onClose={onClose} dir={plan.dir} close={t.close} className="share">
      <div className="sheet-body">
        <p className="chips">
          <a className="main" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">{t.send}</a>
          <button type="button" onClick={copy}>{url ? t.copy : t.copyPlan}</button>
          <button type="button" disabled={!start} onClick={() => download("moroccool-trip.ics", calendar(plan), "text/calendar")}>{t.calendar}</button>
        </p>
        <h3><label htmlFor="trip-day">{t.when}</label></h3>
        <p className="chips"><input id="trip-day" type="date" value={start} onChange={(e) => onPlan(withDate(plan, e.target.value))} /></p>
        <p className="proof" role="status">{said || (start ? "" : t.pickDate)}</p>
      </div>
    </Sheet>
  );
}
