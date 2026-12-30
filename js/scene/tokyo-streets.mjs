import { LAID, makeKit, kitMeshes, shading, treeMesh, treeShades } from './tokyo-kit.mjs?v=3';
import { CAR, CAR_BODY, CAR_PAINT, carFall, carShade } from './tokyo-street.mjs?v=1';
import { SHIBUYA } from './tokyo-places.mjs?v=1';

export const AREAS = [{ id: 'centre', c: [-1250, 1350], R: 1650 }, { id: 'shibuya', c: [...SHIBUYA.c], R: 620 }];

export function decodeStreets(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); if (String.fromCharCode(...b.subarray(0, 4)) !== 'TKS1') throw new Error('tokyo-streets: not its file'); const n = b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24), head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))), S = head.step; let i = 8 + n;
  return head.areas.map(({ id, c, R }) => {
    let x = 0, y = 0; const u = () => { let v = 0, s = 1, k; do { k = b[i++]; v += (k & 127) * s; s *= 128; } while (k & 128); return v; }, z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; }, pt = () => [c[0] + (x += z()) * S, c[1] + (y += z()) * S], many = f => Array.from({ length: u() }, f), line = () => many(pt), dir = () => { const a = u() / 4096 * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; };
    const net = () => { const rings = many(line), tris = new Uint32Array(3 * u()); let k = 0; for (let t = 0; t < tris.length; t++) tris[t] = k += z(); return { rings, tris }; };
    return { id, c, R, road: net(), deck: net(), greens: net(), tracks: many(() => ({ high: u() > 0, line: line() })), along: many(() => ({ h: u() / 10, line: line() })), zebra: many(() => ({ h: u() / 10, w: u(), u: dir(), p: pt() })), stops: many(() => ({ h: u() / 10, side: u() ? 1 : -1, u: dir(), p: pt() })), lanes: many(() => ({ h: u() / 10, line: line() })), posts: many(() => { const h = u() / 10, p = pt(); return [...p, h]; }) };
  });
}
export const KIND = { kerb: 0, lines: 1, zebra: 2, stop: 3, lane: 4 };
export function stripsOf(A) {
  const at = [], is = [], put = (a, b, h, kind, s = 0) => { at.push(a[0], a[1], b[0], b[1]); is.push(Math.min(255, Math.round(h * 10)), kind, Math.round((s % 10) * 20) % 200, 0); }, rim = p => Math.hypot(p[0] - A.c[0], p[1] - A.c[1]) > A.R - 3;
  for (const r of A.road.rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (!(rim(a) && rim(b))) put(a, b, 0.4, KIND.kerb); }
  const bent = (l, h, kind) => { let s = 0; for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], less = (p, q) => { if (!p || !q) return 0; const m = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, c = Math.max(-0.9, Math.min(1, ((q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]) / m)); return Math.min(0.3 * L, h * Math.sqrt((1 - c) / (1 + c))); }, e = less(l[i - 1], a), f = less(b, l[i + 2]); put([a[0] + u[0] * e, a[1] + u[1] * e], [b[0] - u[0] * f, b[1] - u[1] * f], h, kind, s + e); s += L; } };
  for (const a of A.along) bent(a.line, a.h, KIND.lines); for (const a of A.lanes) bent(a.line, a.h, KIND.lane);
  for (const { h, w, u, p } of A.zebra) put([p[0] - u[0] * w / 2, p[1] - u[1] * w / 2], [p[0] + u[0] * w / 2, p[1] + u[1] * w / 2], h, KIND.zebra);
  for (const { h, side, u, p } of A.stops) { const n = [-u[1] * side, u[0] * side]; put([p[0] + n[0] * 0.3, p[1] + n[1] * 0.3], [p[0] + n[0] * (h - 0.5), p[1] + n[1] * (h - 0.5)], 0.2, KIND.stop); }
  return { at: Float32Array.from(at), is: Uint8Array.from(is) };
}
const hash = (i, k = 0) => { const v = Math.sin(i * 78.233 + k * 12.9898) * 43758.5453; return v - Math.floor(v); };
export const GREEN = { step: 4.5, side: 1024, rows: 736 };
export function greensMap(areas) {
  const { step: S, side: W, rows: H } = GREEN, data = new Uint8Array(W * H), at = []; let i0 = 0;
  for (const A of areas) { const n = Math.min(H, Math.ceil(2 * A.R / S)), x0 = A.c[0] - n * S / 2, y0 = A.c[1] - n * S / 2; if (i0 + n > W) throw new Error('tokyo-streets: too much ground for one map of green'); at.push([x0, y0, n * S, i0]);
    for (let j = 0; j < n; j++) { const y = y0 + (j + 0.5) * S, xs = []; for (const l of A.greens.rings) for (let v = 0, u = l.length - 1; v < l.length; u = v++) if (l[u][1] > y !== l[v][1] > y) xs.push(l[u][0] + (y - l[u][1]) / (l[v][1] - l[u][1]) * (l[v][0] - l[u][0])); xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / S - 0.5)); i < n && x0 + (i + 0.5) * S < xs[k + 1]; i++) data[j * W + i0 + i] = 255; }
    i0 += n; }
  return { data, at };
}
export function woodsOf(A) {
  const out = []; A.posts.forEach(([x, y, w], i) => { if (w > 6 && i % 3 && hash(i, 5) > 0.08) out.push(x, y, 1.6 + 0.6 * hash(i, 3), 5.4 + 1.8 * hash(i, 7), 0.85 * hash(i, 11)); });
  return out;
}
export function carsOf(A) {
  const out = []; let n = 0; const h = () => hash(++n, 21);
  for (const { h: half, line } of A.along) {
    if (half < 3.2) continue; const run = [0]; for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const L = run.at(-1); if (L < 16) continue;
    const at = s => { let i = 1; while (i < run.length - 1 && run[i] < s) i++; const l = run[i] - run[i - 1] || 1, d = [(line[i][0] - line[i - 1][0]) / l, (line[i][1] - line[i - 1][1]) / l]; return [line[i - 1][0] + d[0] * (s - run[i - 1]), line[i - 1][1] + d[1] * (s - run[i - 1]), d]; }, lanes = half > 6.2 ? Math.max(1, Math.floor(half / 3.3 + 0.5)) : 1, w = half > 6.2 ? half / lanes : half;
    for (const way of [1, -1]) { const red = h() < 0.45; for (let i = 0; i < lanes; i++) {
      const off = (i + 0.5) * w, put = (s, v) => { const [x, y, d] = at(way > 0 ? L - s : s), e = [d[0] * way, d[1] * way]; out.push(x - e[1] * off, y + e[0] * off, e[0], e[1], v, h(), h(), 0); }; let s = 3 + 1.5 * h();
      if (red) { for (let k = Math.floor(h() * 5); k > 0 && s < L - 4; k--) { put(s, 0); s += 6.3 + 1.7 * h(); } s += 24; } for (s += 30 * h(); s < L - 5; s += 17 + 60 * h() * h()) put(s, 7 + 4 * h());
    } }
  }
  return new Float32Array(out);
}
export function railway(kit, A) {
  const UP = 5.2, HIGH = 14.1, BALLAST = [0.47, 0.445, 0.415], WALL = [0.60, 0.59, 0.57], SLEEP = [0.355, 0.335, 0.32], DIM = [0.006, 0.005, 0.004], P = A.deck.rings.flat();
  for (let i = 0; i < A.deck.tris.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => [...P[A.deck.tris[i + k]], UP]); kit.tri(a, b, c, BALLAST, DIM); }
  for (const r of A.deck.rings) for (let i = 0; i < r.length; i++) { const a = r[(i + 1) % r.length], b = r[i]; kit.quad([...a, 0], [...b, 0], [...b, UP + 0.9], [...a, UP + 0.9], WALL, DIM); kit.quad([...b, UP], [...a, UP], [...a, UP + 0.9], [...b, UP + 0.9], WALL, DIM); }
  const band = (l, off, half, z, col) => { for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue; const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], p = (v, o) => [v[0] + n[0] * o, v[1] + n[1] * o, z]; kit.quad(p(a, off - half), p(b, off - half), p(b, off + half), p(a, off + half), col, DIM); } };
  const GAP = 46, STEEL = [0.50, 0.51, 0.52], POOL = [0.052, 0.056, 0.062]; let side = 1;
  const pool = (x, y, r) => { const k = kit.out().E.length, at = i => [x + r * Math.cos(i * Math.PI / 6), y + r * Math.sin(i * Math.PI / 6), UP + 0.05]; for (let i = 0; i < 12; i++) kit.tri([x, y, UP + 0.05], at(i), at(i + 1), BALLAST, POOL); const E = kit.out().E; for (let i = 0; i < 12; i++) for (let v = 1; v < 3; v++) for (let c = 0; c < 3; c++) E[k + 12 * i + 4 * v + c] = DIM[c]; };
  const masts = line => { let left = GAP / 2; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]]; for (; left < L; left += GAP) {
    const c = [a[0] + u[0] * left, a[1] + u[1] * left], p = (o, z) => [c[0] + n[0] * o, c[1] + n[1] * o, z]; kit.beam(p(-4.3, UP + 6.4), p(4.3, UP + 6.4), 0.34, STEEL, DIM); for (const s of [-1, 1]) kit.beam(p(4.3 * s, UP), p(4.3 * s, UP + 6.4), 0.30, STEEL, DIM);
    side = -side; pool(...p(3.6 * side, 0).slice(0, 2), 6.5); } left -= L; } };
  for (const { high, line } of A.tracks) { if (!high) { for (const o of [-1.9, 1.9]) band(line, o, 1.25, UP + 0.12, SLEEP); masts(line); continue; }
    band(line, 0, 3.6, HIGH, WALL); for (const s of [-1, 1]) for (let i = 1; i < line.length; i++) { const [a, b] = s > 0 ? [line[i], line[i - 1]] : [line[i - 1], line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / L * 3.6, -(b[0] - a[0]) / L * 3.6], p = (v, z) => [v[0] + n[0], v[1] + n[1], z]; kit.quad(p(a, HIGH - 1.6), p(b, HIGH - 1.6), p(b, HIGH + 0.7), p(a, HIGH + 0.7), WALL, DIM); }
    let left = 0; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < L; left += 28) { const x = a[0] + (b[0] - a[0]) * left / L, y = a[1] + (b[1] - a[1]) * left / L; kit.beam([x, y, 0], [x, y, HIGH - 1.4], 1.6, WALL, DIM); } left -= L; } }
}

const PAVING = [0.516, 0.503, 0.482], NEW = [0.27, 0.275, 0.285], ROAD = [0.392, 0.394, 0.402], v3 = c => `vec3(${c.map(v => v.toFixed(4)).join(', ')})`, over = (c, d) => c.map((v, i) => (v / d[i]) ** 2.2);
const TONE = { fresh: over(NEW, PAVING), road: over(ROAD, PAVING), kerb: over([0.68, 0.67, 0.64], PAVING), gutter: over([0.47, 0.465, 0.45], ROAD), line: over([0.84, 0.84, 0.82], ROAD), amber: over([0.85, 0.62, 0.18], ROAD), lane: over([0.38, 0.38, 0.385], PAVING), edge: over([0.80, 0.80, 0.78], PAVING) };
export const KEEPS = 4;
const HEAD = `
  uniform vec3 uArea; uniform vec4 uFrame[${KEEPS}], uBox4[${KEEPS}]; uniform sampler2D uPark, uWater; uniform vec4 uGBox;
  /* how much of the street there is at g, t metres off: not in the woods and on the water, not where a place has its own (off: how far from there, m), not past the area's edge */
  float streetAt(vec2 g, float t, out float off){
    off = 1e4; float k = uStreets * (1.0 - smoothstep(uArea.z - 90.0, uArea.z - 20.0, length(g - uArea.xy))) * (1.0 - smoothstep(1700.0, 2900.0, t)); if (k < 0.004) return 0.0;
    for (int i = 0; i < ${KEEPS}; i++) { vec2 d = g - uFrame[i].xy; vec4 b = uBox4[i]; if (b.x > b.y) { if (b.w > 0.0) off = min(off, length(d) - b.w); continue; }   // (from > to: a round one, the last its radius; nought: none)
      vec2 q = vec2(dot(d, uFrame[i].zw), dot(d, vec2(-uFrame[i].w, uFrame[i].z))), e = max(vec2(b.x, b.z) - q, q - vec2(b.y, b.w)); off = min(off, max(e.x, e.y) < 0.0 ? max(e.x, e.y) : length(max(e, 0.0))); }
    if (off <= 0.0) return 0.0;
    vec2 c = vec2((g.x - uGBox.x) / (uGBox.z - uGBox.x), (uGBox.w - g.y) / (uGBox.w - uGBox.y)); return k * (1.0 - smoothstep(0.3, 0.75, texture2D(uPark, c).r)) * step(0.5, texture2D(uWater, c).r);
  }`;
const LIE = 0.035;

export function createStreets(C) {
  const { THREE, U, root, VEX } = C, group = new THREE.Group(), own = { uFlown: { value: 0 }, uPark: { value: C.park }, uWater: { value: C.water }, uGBox: { value: new THREE.Vector4(...C.box) }, uFrame: { value: Array.from({ length: KEEPS }, () => new THREE.Vector4(0, 0, 1, 0)) }, uBox4: { value: Array.from({ length: KEEPS }, () => new THREE.Vector4(1, 0, 0, 0)) } }; group.visible = false; root.add(group);
  const times = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, depthWrite: false, depthTest: true }, stat = { state: 'none', bytes: 0, strips: 0, triangles: 0, trees: 0, cars: 0 }; let turn = 0, asked = null, kept = [], began = null, map = null;
  const PLACE = `vec3 cc = camOf(vec3(g, ${LIE.toFixed(3)})); vG = g; vT = length(cc); gl_Position = clipOf(cc * 0.9985);`;
  const mats = new Map(), one = (key, make) => { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); };
  const net = a => new THREE.ShaderMaterial({ uniforms: { ...U, ...own, uArea: a }, ...times, side: THREE.DoubleSide, vertexShader: C.GLSL + `varying vec2 vG; varying float vT; void main(){ vec2 g = position.xy; ${PLACE} }`,
    fragmentShader: C.FRAG + HEAD + `varying vec2 vG; varying float vT; void main(){ float off, k = streetAt(vG, vT, off); if (k < 0.004) discard; vec3 c = mix(${v3(TONE.fresh)}, ${v3(TONE.road)}, smoothstep(0.0, 70.0, off)) * (0.93 + 0.14 * vn2(vG / 31.0)); gl_FragColor = vec4(mix(vec3(1.0), c, k), 1.0); }` });
  const strips = a => new THREE.ShaderMaterial({ uniforms: { ...U, ...own, uArea: a }, ...times, side: THREE.DoubleSide,
    vertexShader: C.GLSL + `attribute vec4 aAt, aIs; varying vec2 vG, vST; varying float vT; flat out vec2 vIs;
      void main(){
        float along = position.x, side = position.y, h = aIs.x * 0.1; vec2 d = aAt.zw - aAt.xy; float L = max(length(d), 1e-3); d /= L; vec2 n = vec2(-d.y, d.x), m = mix(aAt.xy, aAt.zw, along); vec3 at = camOf(vec3(m, 0.0));
        float px = at.z > 1.0 ? min(1.0 / max(lensScale(at) * uLens.z, 1e-4), 4.0) : 0.0, w = h + 0.8 * px, s = side * w; vec2 g = m + n * s; vIs = aIs.xy; vST = vec2(aIs.z * 0.05 + along * L, s); ${PLACE}
      }`,
    fragmentShader: C.FRAG + HEAD + `varying vec2 vG, vST; varying float vT; flat in vec2 vIs;
      float px;   // metres a pixel, across the strip
      float lineAt(float d, float w){ return (clamp(d + 0.5 * px, -0.5 * w, 0.5 * w) - clamp(d - 0.5 * px, -0.5 * w, 0.5 * w)) / px; }   // the share of the pixel a line of width w covers, d from its middle
      void main(){
        float off, k = streetAt(vG, vT, off); if (k < 0.004) discard; float s = vST.x, t = vST.y, h = vIs.x * 0.1; px = max(length(vec2(dFdx(t), dFdy(t))), 1e-3); float ps = max(length(vec2(dFdx(s), dFdy(s))), 1e-3); vec3 c = vec3(1.0); int kind = int(vIs.y + 0.5);
        if (kind == 0) c = mix(vec3(1.0), ${v3(TONE.kerb)}, lineAt(t - 0.15, 0.3)) * mix(vec3(1.0), ${v3(TONE.gutter)}, lineAt(t + 0.2, 0.4));
        else if (kind == 1) {
          float dash = mix(clamp((2.5 - abs(mod(s, 10.0) - 2.5)) / ps + 0.5, 0.0, 1.0), 0.5, smoothstep(3.0, 8.0, ps)), white = 0.0, a = abs(t);
          if (h > 6.2) { c = mix(c, ${v3(TONE.amber)}, lineAt(a - 0.2, 0.14)); float n = max(1.0, floor(h / 3.3 + 0.5)), w = h / n, i = floor(a / w + 0.5); if (i > 0.5 && i < n - 0.5) white = lineAt(a - i * w, 0.15) * dash; }
          else if (h > 4.1) white = lineAt(t, 0.15) * dash;
          if (h > 3.0 && h <= 6.2) white = max(white, lineAt(a - h + 0.75, 0.13));
          c = mix(c, ${v3(TONE.line)}, white);
        } else if (kind == 2) { float e = h - 0.55, x = t + e, on = clamp((0.235 - abs(mod(x, 0.95) - 0.235)) / px + 0.5, 0.0, 1.0); on = mix(on, 0.495, smoothstep(0.5, 1.1, px)) * clamp((e - abs(t)) / px + 0.5, 0.0, 1.0); c = mix(c, ${v3(TONE.line)}, on); }
        else if (kind == 3) c = mix(c, ${v3(TONE.line)}, lineAt(t, 0.4));
        else { c = mix(c, ${v3(TONE.lane)}, clamp((h - abs(t)) / px + 0.5, 0.0, 1.0)); if (h > 1.6) c = mix(c, ${v3(TONE.edge)}, lineAt(abs(t) - h + 0.6, 0.12)); }
        gl_FragColor = vec4(mix(vec3(1.0), c, k), 1.0);
      }` });
  const small = [CAR.slice(0, 60 * 7), ...[2, 3].map(k => CAR.slice((30 * k + 6) * 7, (30 * k + 12) * 7)), ...[4, 5].map(k => CAR.slice((30 * k + 18) * 7, (30 * k + 24) * 7))].flat();
  const CARS = `attribute vec4 iA, iB; uniform float uFlown;
      vec3 turned(vec3 q, vec2 d){ return vec3(d * q.x + vec2(-d.y, d.x) * q.y, q.z); }
      bool here(out vec2 at, out vec2 d, float far){ d = iA.zw; at = iA.xy + d * iB.x * uFlown; if (iB.z > uTraffic * 0.95) return false; float off, t = length(camOf(vec3(at, 0.0))); return t < far && streetAt(at, t, off) >= 0.35; }`;
  const drive = a => new THREE.ShaderMaterial({ uniforms: { ...U, ...own, uArea: a }, vertexShader: C.GLSL + HEAD + CARS + `attribute vec3 aN; attribute float aPart; varying vec3 vP, vN, vC; varying float vT, vPart;` + CAR_PAINT + `
      void main(){
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vN = vC = vec3(0.0); vT = vPart = 0.0; vec2 at, d; if (!here(at, d, 2300.0)) return;
        vP = vec3(at, 0.02) + turned(position, d) * vec3(1.0, 1.0, ${VEX.toFixed(2)}); vN = turned(aN, d); vC = paintOf(iB.y); vPart = aPart; vec3 c = camOf(vP); vT = length(c); gl_Position = clipOf(c); }`,
    fragmentShader: C.FRAG + CAR_BODY, depthWrite: true, depthTest: true, ...C.premul });
  const fall = a => new THREE.ShaderMaterial({ uniforms: { ...U, ...own, uArea: a }, vertexShader: C.GLSL + LAID + HEAD + CARS + `varying vec3 vP, vS; varying vec2 vQ; varying float vT;
      void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vS = vec3(0.0); vQ = vec2(0.0); vT = 0.0; vec2 at, d; if (!here(at, d, 900.0)) return; ${carFall(VEX, LIE)} gl_Position = laid(vP, 0.30); }`,
    fragmentShader: C.FRAG + carShade(VEX), ...shading(THREE) });
  const flat2 = l => { const P = []; for (const r of l) for (const p of r) P.push(p[0], p[1], 0); return P; };
  async function build(areas, t) {
    const made = [], late = async () => { await C.rest(); return t !== turn; }; for (const A of areas) {
      const a = { value: new THREE.Vector3(A.c[0], A.c[1], A.R) }, lay = (N, order) => { if (!N.tris.length) return; const P = flat2(N.rings), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); g.setIndex(new THREE.BufferAttribute(P.length / 3 < 65536 ? Uint16Array.from(N.tris) : N.tris, 1)); const m = new THREE.Mesh(g, one(A.id + ' road', () => net(a))); m.renderOrder = order; made.push(m); stat.bytes += 4 * P.length + g.index.array.byteLength; stat.triangles += N.tris.length / 3; };
      lay(A.road, 5.4301); if (await late()) return;
      const S = stripsOf(A), q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0], 3)); q.setAttribute('aAt', new THREE.InstancedBufferAttribute(S.at, 4)); q.setAttribute('aIs', new THREE.InstancedBufferAttribute(S.is, 4)); q.instanceCount = S.at.length / 4; const n = new THREE.Mesh(q, one(A.id + ' strips', () => strips(a))); n.renderOrder = 5.4302; made.push(n); stat.bytes += S.at.byteLength + S.is.byteLength; stat.strips += q.instanceCount; if (await late()) return;
      const kit = makeKit(); railway(kit, A); if (kit.counts().bytes) { made.push(...kitMeshes(kit, { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX })); stat.bytes += kit.counts().bytes; } if (await late()) return;
      const cars = carsOf(A); if (cars.length) { const g = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(small), 7), ib = new THREE.InstancedInterleavedBuffer(cars, 8); for (const [k, w, o] of [['position', 3, 0], ['aN', 3, 3], ['aPart', 1, 6]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, w, o)); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = cars.length / 8; const m = new THREE.Mesh(g, one(A.id + ' cars', () => drive(a))); m.renderOrder = 5.42; made.push(m); const f = new THREE.InstancedBufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); f.setAttribute('iA', g.getAttribute('iA')); f.setAttribute('iB', g.getAttribute('iB')); f.instanceCount = g.instanceCount; const o = new THREE.Mesh(f, one(A.id + ' falls', () => fall(a))); o.renderOrder = 5.4304; made.push(o); stat.cars += cars.length / 8; stat.bytes += cars.byteLength; } if (await late()) return;
      const W = woodsOf(A), by = new Map([['', []]]); for (let i = 0; i < W.length; i += 5) { const p = C.places.find(p => (p.laid || []).some(([[x, y, ux, uy], [u0, u1, v0, v1]]) => { const dx = W[i] - x, dy = W[i + 1] - y, u = dx * ux + dy * uy, v = dy * ux - dx * uy; return u0 > u1 ? dx * dx + dy * dy < v1 * v1 : u > u0 && u < u1 && v > v0 && v < v1; }))?.id || ''; if (!by.has(p)) by.set(p, []); by.get(p).push(...W.slice(i, i + 5)); }
      for (const [id, l] of by) if (l.length) { const m = treeMesh(l, { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX }); const s = treeShades(l, [], { THREE, U, FRAG: C.FRAG, GLSL: C.GLSL, VEX }); s.renderOrder = 5.4303; m.userData.of = s.userData.of = id; made.push(m, s); stat.bytes += 88 * l.length / 5; stat.trees += l.length / 5; } if (await late()) return;
    }
    for (const m of made) { m.frustumCulled = false; if (C.compile) await C.compile(m); await C.prime(m); if (t !== turn) return; group.add(m); } areas.slice(0, U.uLaid.value.length).forEach((A, i) => U.uLaid.value[i].set(A.c[0], A.c[1], A.R, 1)); { const G = greensMap(areas); map = new THREE.DataTexture(G.data, GREEN.side, GREEN.rows, THREE.RedFormat, THREE.UnsignedByteType); Object.assign(map, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true }); U.uGreen.value = map; U.uGreenOf.value.set(GREEN.step, GREEN.side, GREEN.rows); G.at.slice(0, U.uGreenAt.value.length).forEach((a, i) => U.uGreenAt.value[i].set(...a)); stat.bytes += G.data.length; } stat.state = 'ready'; planted();
  }
  const planted = () => { for (const m of group.children) if (m.userData.of) m.visible = !kept.includes(m.userData.of); };
  return {
    want(file) { if (asked) return asked; const t = ++turn; stat.state = 'building'; return asked = file().then(b => (t === turn ? build(decodeStreets(b), t) : null)).catch(e => { if (t !== turn) return; stat.state = 'failed'; asked = null; stat.error = String(e).slice(0, 160); }); },
    ready: () => stat.state === 'ready', settled: () => stat.state === 'ready' || stat.state === 'failed',
    keep(ids) { kept = ids; const l = C.places.filter(p => ids.includes(p.id)).flatMap(p => p.laid || []); for (let i = 0; i < KEEPS; i++) { const [f, b] = l[i] || [[0, 0, 1, 0], [1, 0, 0, 0]]; own.uFrame.value[i].set(...f); own.uBox4.value[i].set(...b); } planted(); },
    show(k) { const v = stat.state === 'ready' ? k : 0; U.uStreets.value = v; group.visible = v > 0.004; if (!group.visible) began = null; else { began ??= U.uClock.value; own.uFlown.value = U.uClock.value - began - 1.6; } },
    forget() { turn++; group.traverse(o => { o.geometry?.dispose(); }); group.clear(); map?.dispose(); map = U.uGreen.value = null; for (const v of U.uLaid.value) v.set(0, 0, -1e6, 0); asked = null; Object.assign(stat, { state: 'none', bytes: 0, strips: 0, triangles: 0, trees: 0, cars: 0 }); this.show(0); },
    debug: () => ({ ...stat, MB: +(stat.bytes / 1e6).toFixed(2), share: U.uStreets.value }),
  };
}
