import GlassPlanner, { type Plan, type Request } from "./glass/GlassPlanner";
import { loadMap } from "./glass/map-style";
import { pack, unpack } from "./glass/trip";
import type { Answer, PlanEvent } from "../shared/plan";
import { photo, sound } from "./media";

async function makePlan(r: Request, onStep: (line: string) => void): Promise<Plan | Answer> {
  const res = await fetch(r.plan ? "/api/edit" : "/api/plan", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: r.text, op: r.op, state: r.plan?.state, options: r.options, day: r.day, ask: r.ask, history: r.plan ? r.history?.slice(-3).map(({ ask, text }) => ({ ask, text })) : undefined, now: new Date().toString().slice(0, 21), photo: r.photo ? await photo(r.photo) : undefined, audio: r.audio ? await sound(r.audio) : undefined }),
  }).catch(() => { throw new Error("You seem to be offline. Please try again."); });
  if (!res.ok || !res.body) throw new Error("Something went wrong. Please try again.");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let rest = ""; ;) {
    const { value, done } = await reader.read();
    rest += value ?? "";
    const lines = rest.split("\n"); rest = done ? "" : lines.pop()!;
    for (const l of lines) {
      if (!l.trim()) continue;
      const e = JSON.parse(l) as PlanEvent;
      if (e.type === "step") onStep(e.text);
      if (e.type === "error") throw new Error(e.message);
      if (e.type === "answer") return e.answer;
      if (e.type === "plan") { await Promise.all([...new Set(e.plan.days.map((d) => d.city))].map(loadMap)); return e.plan; }
    }
    if (done) throw new Error("The connection stopped. Please try again.");
  }
}

const post = async (url: string, body: unknown) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(String(r.status)); return r; };
/** A plan that came in through a link. The server checks it like any other plan. */
async function shared(): Promise<Plan | null> {
  const code = /^#trip=([\w-]+)$/.exec(location.hash)?.[1];
  if (!code) return null;
  history.replaceState(null, "", location.pathname + location.search);
  const p = await makePlan({ text: "", op: { op: "open" }, plan: { state: await unpack(code) } as Plan }, () => {});
  return "text" in p ? null : p;
}

export default function App() {
  return <GlassPlanner shared={shared} link={async (p) => `${location.origin}${location.pathname}#trip=${await pack(p.state)}`}
    tell={(p, day) => post("/api/story", { state: p.state, day }).then((r) => r.json())}
    speak={(text, lang) => post("/api/speak", { text, lang }).then((r) => r.blob())}
    logo="/api/logo" cityPhoto={(c) => `/api/city-photo/${c}`} mapCredit="Map data © OpenStreetMap contributors, Overture Maps" makePlan={makePlan} />;
}
