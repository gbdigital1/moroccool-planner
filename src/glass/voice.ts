// Listens to the microphone and turns the voice into four smooth bands (deep to bright) that the screen can move with.
export type Voice = { bands: [number, number, number, number]; level: number };
export const quiet = (): Voice => ({ bands: [0, 0, 0, 0], level: 0 });
const HZ = [[90, 280], [280, 900], [900, 2600], [2600, 7000]];

/** Records until stop() is called, or until the speaker has been silent for a moment. */
export async function listen(on: { move: (v: Voice) => void; done: (sound: Blob | null) => void }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext(), an = ctx.createAnalyser();
  an.fftSize = 1024; an.smoothingTimeConstant = 0.55; an.minDecibels = -82; an.maxDecibels = -22;
  ctx.createMediaStreamSource(stream).connect(an); ctx.resume();
  const bins = new Uint8Array(an.frequencyBinCount), step = ctx.sampleRate / an.fftSize, v = quiet();
  const parts: Blob[] = [], mr = new MediaRecorder(stream), begin = performance.now();
  let raf = 0, keep = true, spoke = 0, last = begin, before = begin;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - before) / 1000); before = now;
    an.getByteFrequencyData(bins);
    HZ.forEach(([lo, hi], i) => {
      const a = Math.floor(lo / step), b = Math.min(bins.length, Math.ceil(hi / step));
      let sum = 0; for (let k = a; k < b; k++) sum += bins[k];
      const to = Math.min(1, Math.max(0, sum / (b - a) / 255 - 0.12) * 1.75);
      v.bands[i] += (to - v.bands[i]) * (1 - Math.exp(-dt * (to > v.bands[i] ? 26 : 7))); // quick to rise, slow to fall
    });
    v.level = Math.min(1, v.bands[0] * 0.4 + v.bands[1] * 0.45 + v.bands[2] * 0.3);
    if (v.level > 0.16) { spoke += dt; last = now; }
    on.move(v);
    if ((spoke > 0.5 && now - last > 2200) || now - begin > 60000) stop();
  };
  const stop = () => { if (mr.state !== "inactive") mr.stop(); };
  mr.ondataavailable = (e) => parts.push(e.data);
  mr.onstop = () => {
    cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); on.move(quiet());
    on.done(keep && parts.length ? new Blob(parts, { type: mr.mimeType }) : null);
  };
  mr.start(); raf = requestAnimationFrame(tick);
  return { stop, cancel: () => { keep = false; stop(); } };
}

/** Draws the voice as folded ribbons of light, in Moroccool's green and gold. */
export function drawWave(c: HTMLCanvasElement, v: Voice, ms: number, still: boolean) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext("2d")!, t = still ? 0 : ms / 1000;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
  const INK = [["0,190,104", 1.1, 1.5], ["255,196,84", 1.7, -2.1], ["96,232,178", 2.4, 2.9], ["255,244,214", 3.3, -3.8]] as const;
  INK.forEach(([rgb, folds, speed], i) => {
    const amp = h * 0.47 * Math.tanh(0.07 + 0.95 * v.bands[i] + 0.3 * v.level), fill = g.createLinearGradient(0, 0, w, 0);
    fill.addColorStop(0, `rgba(${rgb},0)`); fill.addColorStop(0.5, `rgba(${rgb},${0.34 + 0.4 * v.bands[i]})`); fill.addColorStop(1, `rgba(${rgb},0)`);
    const y = (x: number, side: number) => {
      const u = x / w, bell = Math.sin(Math.PI * u) ** 2;
      return h / 2 + bell * amp * Math.sin(u * Math.PI * 2 * folds + t * speed + i * 1.3 + side * (0.75 + 0.35 * Math.sin(t * 0.7 + i)));
    };
    g.beginPath();
    for (let x = 0; x <= w; x += 5) g.lineTo(x, y(x, 0));
    for (let x = w; x >= 0; x -= 5) g.lineTo(x, y(x, 1));
    g.closePath(); g.fillStyle = fill; g.fill();
    g.beginPath();
    for (let x = 0; x <= w; x += 5) g.lineTo(x, y(x, 0));
    g.strokeStyle = fill; g.lineWidth = 1.6; g.stroke();
  });
}
