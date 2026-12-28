// Reads text aloud: Gemini's voice when the server offers it, otherwise the voice of the device.
import type { Lang, StoryPart } from "../../shared/plan";

export type Voice = { play: () => void; pause: () => void; stop: () => void };
export type Speak = (text: string, lang: Lang | "darija") => Promise<Blob | null>;
type On = { part: (i: number) => void; state: (s: "playing" | "paused" | "done" | "silent") => void };
const TAG: Record<Lang | "darija", string> = { en: "en", fr: "fr", ar: "ar", es: "es", darija: "ar" };

const voices = () => new Promise<SpeechSynthesisVoice[]>((ok) => {
  if (!("speechSynthesis" in window)) return ok([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return ok(now);
  const done = () => ok(speechSynthesis.getVoices());
  speechSynthesis.addEventListener("voiceschanged", done, { once: true }); setTimeout(done, 700);
});

export async function read(parts: StoryPart[], lang: Lang | "darija", speak: Speak | undefined, on: On, gone: () => boolean): Promise<Voice | null> {
  const blob = await speak?.(parts.map((p) => p.text).join("\n\n"), lang).catch(() => null);
  if (gone()) return null;
  if (blob) {
    const url = URL.createObjectURL(blob), a = new Audio(url), total = parts.reduce((n, p) => n + p.text.length, 0);
    let at = -1, over = false;
    // The sound is one piece, so each part begins at its share of the words.
    a.ontimeupdate = () => {
      let left = (a.currentTime / (a.duration || 1)) * total, i = 0;
      while (i < parts.length - 1 && left > parts[i].text.length) left -= parts[i++].text.length;
      if (i !== at) on.part((at = i));
    };
    a.onplay = () => on.state("playing"); a.onpause = () => { if (!a.ended && !over) on.state("paused"); }; a.onended = () => { at = -1; on.state("done"); };
    const play = () => { a.play().catch(() => on.state("paused")); };
    play();
    return { play, pause: () => a.pause(), stop: () => { over = true; a.pause(); URL.revokeObjectURL(url); } };
  }
  const mine = (await voices()).filter((v) => v.lang.toLowerCase().startsWith(TAG[lang]));
  if (gone()) return null;
  const voice = mine.find((v) => /natural|premium|enhanced|google/i.test(v.name)) ?? mine[0];
  if (!voice) {
    on.state("silent");
    if (parts.length < 2) return null;
    // Without any voice the words still pass by at reading speed, and the map still follows.
    let i = 0, id = 0;
    const next = () => { if (i >= parts.length) { i = 0; return on.state("done"); } on.part(i); id = window.setTimeout(() => { i++; next(); }, 1200 + parts[i].text.length * 55); };
    const play = () => { clearTimeout(id); on.state("playing"); next(); };
    play();
    return { play, pause: () => { clearTimeout(id); on.state("paused"); }, stop: () => clearTimeout(id) };
  }
  let i = 0, run = 0;
  const next = () => {
    const me = run;
    if (i >= parts.length) { i = 0; return on.state("done"); }
    const u = new SpeechSynthesisUtterance(parts[i].text);
    u.voice = voice; u.lang = voice.lang; u.rate = lang === "darija" ? 0.8 : 0.96;
    on.part(i);
    u.onend = () => { if (me === run) { i++; next(); } };
    u.onerror = () => { if (me === run) on.state("paused"); };
    speechSynthesis.speak(u);
  };
  // Some browsers cannot resume a paused voice, so play starts the current part again.
  const halt = () => { run++; speechSynthesis.cancel(); };
  const play = () => { halt(); on.state("playing"); next(); };
  play();
  return { play, pause: () => { halt(); on.state("paused"); }, stop: halt };
}
