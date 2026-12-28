// Moroccool glass scene: one WebGL canvas draws the city photo AND the refracting glass.
// Any element with data-glass="<corner radius in px>" becomes real glass, in every modern browser.
type Shot = { tex: WebGLTexture; w: number; h: number; fx: number; fy: number };
export type Scene = {
  show: (url: string, focus?: [number, number], from?: { x: number; y: number }) => Promise<void>;
  set: (v: { busy?: boolean; scrim?: number; paused?: boolean; hold?: boolean }) => void;
  destroy: () => void;
};
const MAX = 5;

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D A, B;
uniform vec4 aBox, bBox;            // size.xy, focus.xy
uniform vec2 res, origin, ptr;
uniform float t, sway, open, busy, scrim, scale;
uniform vec4 P[${MAX}];             // centre.xy, half size.xy
uniform vec2 Q[${MAX}];             // radius, opacity
uniform int n;
out vec4 o;

vec3 shot(sampler2D s, vec4 box, vec2 px, float lod){
  float k = max(res.x / box.x, res.y / box.y) * (1.07 + .025 * sin(sway * .07));
  vec2 vis = res / (box.xy * k);
  vec2 drift = vec2(sin(sway * .05), cos(sway * .043)) * .006;
  return textureLod(s, (1. - vis) * box.zw + px / res * vis + drift, lod).rgb;
}
float rbox(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
// Horseshoe arch: the doorway the next city arrives through.
float arch(vec2 p){
  return min(length(p + vec2(0., .22)) - .46, rbox(p - vec2(0., .3), vec2(.37, .55), .02));
}
vec3 world(vec2 px, float lod){
  if (open <= 0.) return shot(A, aBox, px, lod);
  float R = open * open * 3.1 * max(res.x, res.y) + 1.;
  float d = arch((px - origin) / R) * R;
  float rim = exp(-abs(d) / (26. * scale));
  vec2 push = normalize(px - origin + .001) * rim * 34. * scale;
  float m = smoothstep(1.5, -1.5, d);
  vec3 c = mix(shot(A, aBox, px - push, lod), shot(B, bBox, px - push, lod), m);
  return c + vec3(1., .86, .6) * rim * .28 * (1. - open);
}
vec3 graded(vec2 px, float lod){
  vec3 c = world(px, lod);
  vec2 u = px / res;
  float top = smoothstep(.24, 0., u.y) * .34;
  float low = smoothstep(.74, 1., u.y) * .5;
  float mid = exp(-pow(length((u - vec2(.5, .4)) * vec2(1.25, 2.3)), 2.)) * scrim;
  c = max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.16), 0.);
  return c * (1. - top) * (1. - low) * (1. - mid);
}
vec3 frost(vec2 px, float r){
  vec3 c = vec3(0.);
  for (int i = 0; i < 14; i++){
    float f = (float(i) + .5) / 14., a = float(i) * 2.39996;
    c += graded(px + vec2(cos(a), sin(a)) * sqrt(f) * r, 3.2);
  }
  return c / 14.;
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec3 c = graded(px, 0.);
  for (int i = 0; i < n; i++){
    vec2 p = px - P[i].xy, b = P[i].zw;
    float r = min(Q[i].x, min(b.x, b.y)), k = Q[i].y;
    if (k < .01) continue;
    float d = rbox(p, b, r);
    float sh = rbox(p - vec2(0., 14. * scale), b, r);
    if (d > 0.) c *= 1. - .34 * k * exp(-max(sh, 0.) / (30. * scale));
    if (d < 1.){
      vec2 e = vec2(1., 0.);
      vec2 nrm = normalize(vec2(rbox(p + e.xy, b, r) - rbox(p - e.xy, b, r),
                                rbox(p + e.yx, b, r) - rbox(p - e.yx, b, r)) + 1e-5);
      float bez = min(38. * scale, min(b.x, b.y) * .8);
      float x = clamp(1. + d / bez, 0., 1.);           // 0 inside, 1 at the edge
      float bend = x * x * x * (.4 + .6 * x);
      vec2 off = -nrm * bend * bez * 2.3;
      vec3 rim = vec3(graded(px + off, 1.).r, graded(px + off * 1.12, 1.).g, graded(px + off * 1.24, 1.).b);
      vec3 g = mix(frost(px - p * .06 + off * .5, 11. * scale), rim, smoothstep(.3, .8, x));
      float l = dot(g, vec3(.3, .59, .11));
      g = max(mix(vec3(l), g, 1.3), 0.);
      g = 1.12 * g / (1. + 1.7 * g) + .03;               // keeps white text readable on any photo
      vec2 L = normalize(ptr - P[i].xy + vec2(.001, -.001));
      float edge = smoothstep(-2.6 * scale, -.6 * scale, d);
      float lit = pow(abs(dot(nrm, L)), 3.);
      g += edge * (.2 + .7 * lit);
      g += bend * .12 + smoothstep(0., -b.y * 2., p.y - b.y) * .05;
      if (i == 0){                                      // the composer glows while thinking or listening
        float a = atan(p.y / b.y, p.x / b.x);
        float run = pow(.5 + .5 * cos(a - t * 3.2), 5.);
        g += (exp(d / (9. * scale)) * run * busy) * vec3(1., .74, .3) * .95;
      }
      c = mix(c, g, smoothstep(.8, -.8, d) * k);
    }
  }
  float grain = fract(sin(dot(px, vec2(12.99, 78.23))) * 43758.5) - .5;
  o = vec4(c + grain * .012, 1.);
}`;

export function createScene(canvas: HTMLCanvasElement): Scene | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U: Record<string, WebGLUniformLocation | null> = {};
  for (const k of ["A", "B", "aBox", "bBox", "res", "origin", "ptr", "t", "sway", "open", "busy", "scrim", "scale", "P", "Q", "n"])
    U[k] = gl.getUniformLocation(prog, k);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let a: Shot | null = null, b: Shot | null = null;
  let open = 0, from = { x: innerWidth / 2, y: innerHeight * 0.6 }, start = 0;
  let ptr = { x: innerWidth * 0.3, y: 0 }, aim = { ...ptr };
  let hold = false, sway = 0;
  let want = { busy: 0, scrim: 0.42 }, now = { ...want };
  let raf = 0, last = 0, wake = 0, token = 0, dead = false, paused = false, dpr = 1;
  const poke = (ms = 900) => { wake = Math.max(wake, performance.now() + ms); };

  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / Math.max(1, w * h)));
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height); poke();
  };
  const upload = (img: ImageBitmap, f: [number, number]): Shot => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    return { tex, w: img.width, h: img.height, fx: f[0], fy: f[1] };
  };
  const land = () => { if (b) { if (a) gl.deleteTexture(a.tex); a = b; b = null; } open = 0; };

  const frame = (ms: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const active = b || ms < wake || want.busy;
    if (paused || document.hidden || !a || (!active && (still || ms - last < 32))) return; // 30fps when idle
    if (!hold && !still) sway += Math.min(100, ms - last) / 1000; // the photo stands still while someone speaks
    last = ms;
    if (b) { open = Math.min(1, (ms - start) / 1500); if (open >= 1) land(); }
    for (const k of ["busy", "scrim"] as const) now[k] += (want[k] - now[k]) * 0.12;
    ptr.x += (aim.x - ptr.x) * 0.1; ptr.y += (aim.y - ptr.y) * 0.1;
    const els = [...document.querySelectorAll<HTMLElement>("[data-glass]")].slice(0, MAX);
    const P = new Float32Array(MAX * 4), Q = new Float32Array(MAX * 2);
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      P.set([(r.left + r.width / 2) * dpr, (r.top + r.height / 2) * dpr, (r.width / 2) * dpr, (r.height / 2) * dpr], i * 4);
      Q.set([Number(el.dataset.glass) * dpr, r.width ? Number(getComputedStyle(el).opacity) : 0], i * 2);
    });
    const s = b ?? a!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a!.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1);
    gl.uniform4f(U.aBox, a!.w, a!.h, a!.fx, a!.fy); gl.uniform4f(U.bBox, s.w, s.h, s.fx, s.fy);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform2f(U.origin, from.x * dpr, from.y * dpr); gl.uniform2f(U.ptr, ptr.x * dpr, ptr.y * dpr);
    gl.uniform1f(U.t, still ? 0 : ms / 1000); gl.uniform1f(U.sway, sway); gl.uniform1f(U.open, open);
    gl.uniform1f(U.busy, now.busy); 
    gl.uniform1f(U.scrim, now.scrim); gl.uniform1f(U.scale, dpr);
    gl.uniform4fv(U.P, P); gl.uniform2fv(U.Q, Q); gl.uniform1i(U.n, els.length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const move = (e: PointerEvent) => { aim = { x: e.clientX, y: e.clientY }; poke(600); };
  const nudge = () => poke();
  const ro = new ResizeObserver(size); ro.observe(canvas);
  addEventListener("pointermove", move, { passive: true });
  for (const k of ["input", "click", "transitionrun", "scroll"]) addEventListener(k, nudge, true);
  size(); raf = requestAnimationFrame(frame);

  return {
    async show(url, focus = [0.5, 0.5], at) {
      const mine = ++token;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Photo ${res.status}`);
      const img = await createImageBitmap(await res.blob());
      if (dead || mine !== token) return;
      if (b) land();
      if (!a || still) { if (a) gl.deleteTexture(a.tex); a = upload(img, focus); poke(); }
      else { b = upload(img, focus); if (at) from = at; start = performance.now(); }
      img.close();
    },
    set(v) {
      if (v.busy !== undefined) want.busy = v.busy ? 1 : 0;
      if (v.hold !== undefined) hold = v.hold;
      if (v.scrim !== undefined) want.scrim = v.scrim;
      if (v.paused !== undefined) paused = v.paused;
      poke();
    },
    destroy() {
      dead = true; cancelAnimationFrame(raf); ro.disconnect();
      removeEventListener("pointermove", move);
      for (const k of ["input", "click", "transitionrun", "scroll"]) removeEventListener(k, nudge, true);
    },
  };
}
