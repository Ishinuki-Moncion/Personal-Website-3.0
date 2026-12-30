import { LAID, LIGHT, SHADE, once, ring, shading } from './tokyo-kit.mjs?v=3';
import { GINZA } from './tokyo-places.mjs?v=1';

const G = GINZA, at = (s, t) => [G.c[0] + G.a[0] * s + G.b[0] * t, G.c[1] + G.a[1] * s + G.b[1] * t];
const ASPH = [0.27, 0.275, 0.285], PAVE = [0.60, 0.585, 0.56], KERB = [0.64, 0.63, 0.60], GUTTER = [0.44, 0.435, 0.42], LINE = [0.86, 0.86, 0.84], AMBER = [0.85, 0.62, 0.18];
export const UP = { road: 0.05, paint: 0.12, walk: 0.24 };
const SHOPS = [0.090, 0.068, 0.043], ROAD = [0, 0, 0], PAINT = [0.03, 0.027, 0.022];

export function floor(kit, [x, y], r, col, lit) { const n = 32, step = r / Math.ceil(r / 55); for (let k = 0; k < Math.round(r / step); k++) { const a = ring(x, y, k * step, n), b = ring(x, y, (k + 1) * step, n); for (let i = 0; i < n; i++) { const j = (i + 1) % n; kit.tri([...a[i], 0.02], [...b[i], 0.02], [...b[j], 0.02], col, lit, LIGHT.street); if (k) kit.tri([...a[i], 0.02], [...b[j], 0.02], [...a[j], 0.02], col, lit, LIGHT.street); } } }
export function crossing(kit) {
  const L = G.own, q = (s0, s1, t0, t1, z, col, lit) => { const n = Math.ceil((s1 - s0) / 60), m = Math.ceil((t1 - t0) / 60); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, c = t0 + (t1 - t0) * j / m, d = t0 + (t1 - t0) * (j + 1) / m; kit.quad([...at(a, c), z], [...at(a, d), z], [...at(b, d), z], [...at(b, c), z], col, lit, LIGHT.street); } };
  floor(kit, G.c, L, PAVE.map(v => v * 0.86), SHOPS.map(v => v * 0.6));
  q(-L, L, -G.ha, G.ha, UP.road, ASPH, ROAD); q(-G.hb, G.hb, -L, L, UP.road, ASPH, ROAD);
  const face = (a, b, to) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60), p = k => at(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); for (let i = 0; i < n; i++) { let c = p(i), d = p(i + 1); if ((d[1] - c[1]) * to[0] - (d[0] - c[0]) * to[1] < 0) [c, d] = [d, c]; kit.quad([...c, UP.road], [...d, UP.road], [...d, UP.walk], [...c, UP.walk], KERB, SHOPS.map(v => v * 0.6), LIGHT.street); } };
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    const S = (a, b) => (e > 0 ? [a, b] : [-b, -a]), T = (a, b) => (f > 0 ? [a, b] : [-b, -a]), put = (s, t, z, col, lit) => q(...s, ...t, z, col, lit);
    put(S(G.hb + 0.3, L), T(G.ha + 0.3, G.wa), UP.walk, PAVE, SHOPS); put(S(G.hb + 0.3, G.wb), T(G.ha + 0.3, L), UP.walk, PAVE, SHOPS);
    put(S(G.hb, L), T(G.ha, G.ha + 0.3), UP.walk, KERB, SHOPS); put(S(G.hb, G.hb + 0.3), T(G.ha, L), UP.walk, KERB, SHOPS); face([e * G.hb, f * G.ha], [e * L, f * G.ha], G.b.map(v => -f * v)); face([e * G.hb, f * G.ha], [e * G.hb, f * L], G.a.map(v => -e * v));
    put(S(G.hb, L), T(G.ha - 0.5, G.ha), UP.road + 0.02, GUTTER, ROAD); put(S(G.hb - 0.5, G.hb), T(G.ha - 0.5, L), UP.road + 0.02, GUTTER, ROAD);
  }
  for (const e of [-1, 1]) {
    for (let s = 24; s < L; s += 9) { for (const t of [-5.6, 5.6]) q(e * s - 2.4, e * s + 2.4, t - 0.09, t + 0.09, UP.paint, LINE, PAINT); q(-0.09, 0.09, e * s - 2.4, e * s + 2.4, UP.paint, LINE, PAINT); }
    for (const t of [-0.22, 0.22]) q(e > 0 ? 22 : -L, e > 0 ? L : -22, t - 0.08, t + 0.08, UP.paint, AMBER, PAINT);
    for (let t = -G.ha + 0.8; t < G.ha - 0.4; t += 1.05) q(e * (G.hb + 5) - 2.2, e * (G.hb + 5) + 2.2, t, t + 0.52, UP.paint, LINE, PAINT);
    for (let s = -G.hb + 0.7; s < G.hb - 0.4; s += 1.05) q(s, s + 0.52, e * (G.ha + 5) - 2.2, e * (G.ha + 5) + 2.2, UP.paint, LINE, PAINT);
    q(e * (G.hb + 9.4) - 0.25, e * (G.hb + 9.4) + 0.25, e > 0 ? 0.3 : -G.ha, e > 0 ? G.ha : -0.3, UP.paint, LINE, PAINT); q(e > 0 ? -G.hb : 0.3, e > 0 ? -0.3 : G.hb, e * (G.ha + 9.4) - 0.25, e * (G.ha + 9.4) + 0.25, UP.paint, LINE, PAINT);
    for (let s = 26; s < L; s += 27) for (const o of [-1, 1]) for (const [x, y] of [at(e * s, o * (G.ha + 1)), at(o * (G.hb + 1), e * s)]) { kit.posts.push([x, y, 8.4, 0.5]); kit.beam([x, y, 0], [x, y, 8.2], 0.24, [0.30, 0.31, 0.32], [0.05, 0.04, 0.028]); kit.loft(ring(x, y, 0.55, 6), 8.1, ring(x, y, 0.4, 6), 8.7, [0.8, 0.78, 0.72], [3.0, 2.1, 1.15], 0); }
  }
}

export function avenueTrees() {
  const out = [], h = i => { const v = Math.sin(i * 78.233) * 43758.5453; return v - Math.floor(v); }; let n = 0;
  for (const [half, far, along] of [[G.hb, 340, true], [G.ha, 150, false]]) for (const e of [-1, 1]) for (let s = -far; s <= far; s += 10.5) { n++; if (Math.abs(s) < 27 || h(n + 5) < 0.08) continue; const o = e * (half + 1.7), [x, y] = along ? at(o, s + 2 * h(n)) : at(s + 2 * h(n), o); out.push(x, y, 1.6 + 0.6 * h(n + 3), 5.4 + 1.8 * h(n + 7), 0.85 * h(n + 11)); }
  return out;
}
const box = (x0, x1, y0, y1, z0, z1, part, taper = 0) => {
  const t = taper, v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0 + t, y0 + t * 0.4, z1], [x1 - t * 1.6, y0 + t * 0.4, z1], [x1 - t * 1.6, y1 - t * 0.4, z1], [x0 + t, y1 - t * 0.4, z1]], out = [];
  for (const [a, b, c, d, n] of [[0, 1, 5, 4, [0, -1, 0]], [1, 2, 6, 5, [1, 0, 0]], [2, 3, 7, 6, [0, 1, 0]], [3, 0, 4, 7, [-1, 0, 0]], [4, 5, 6, 7, [0, 0, 1]]]) for (const i of [a, b, c, a, c, d]) out.push(...v[i], ...n, part);
  return out;
};
export const CAR = [...box(-2.25, 2.25, -0.88, 0.88, 0.28, 0.98, 0), ...box(-1.55, 1.25, -0.78, 0.78, 0.98, 1.52, 1, 0.42), ...box(2.2, 2.32, -0.80, -0.42, 0.55, 0.78, 2), ...box(2.2, 2.32, 0.42, 0.80, 0.55, 0.78, 2), ...box(-2.32, -2.2, -0.82, -0.40, 0.60, 0.82, 3), ...box(-2.32, -2.2, 0.40, 0.82, 0.60, 0.82, 3), ...box(-2.05, 2.05, -0.80, 0.80, 0.14, 0.30, 4),
  ...[-1.36, 1.36].flatMap(x => [-1, 1].flatMap(e => Array.from({ length: 6 }, (_, i) => [0, i + 1, i + 2].flatMap(k => { const a = (0.5 - e * k) * Math.PI / 4; return [x + 0.33 * Math.cos(a), e * 0.90, 0.33 + 0.33 * Math.sin(a), 0, e, 0, 4]; })).flat()))];
export function wayOf(pts) {
  const run = [0]; let best = Infinity, zero = 0;
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l = Math.hypot(dx, dy), t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (l * l))), d = Math.hypot(ax + t * dx, ay + t * dy); if (d < best - 1e-9) { best = d; zero = run[i - 1] + t * l; } run.push(run[i - 1] + l); }
  const legs = pts.slice(1).map((p, i) => { const l = run[i + 1] - run[i]; return { s: run[i] - zero, e: run[i + 1] - zero, p: pts[i], d: [(p[0] - pts[i][0]) / l, (p[1] - pts[i][1]) / l] }; }), V = a => `vec2(${a.map(x => x.toFixed(4)).join(', ')})`;
  const at = s => { const g = legs.find(g => s < g.e) || legs.at(-1); return [g.p[0] + g.d[0] * (s - g.s), g.p[1] + g.d[1] * (s - g.s)]; };
  return { from: -zero, to: run.at(-1) - zero, at, glsl: legs.map((g, i) => `${i < legs.length - 1 ? `s < ${g.e.toFixed(2)} ? ` : ''}${V(g.p)} + ${V(g.d)} * (s - ${g.s.toFixed(3)})`).join(' : ') };
}
const END = G.own - 7;
export const GINZA_CARS = { c: G.c, cycle: 26, comes: [16, 2.4], still: 5, ways: [
  { pts: [[-END * G.a[0], -END * G.a[1]], [END * G.a[0], END * G.a[1]]], starts: 0, holds: [G.hb + 12, G.hb + 12], lanes: [2.9, 8.4], n: 7 },
  { pts: [[-END * G.b[0], -END * G.b[1]], [END * G.b[0], END * G.b[1]]], starts: 13, holds: [G.ha + 12, G.ha + 12], lanes: [4.1], n: 6 },
] };
export function queue(J = GINZA_CARS) {
  const out = []; let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const age of [0, 1, 2, 3]) J.ways.forEach((w, k) => { for (const way of [1, -1]) for (const lane of w.lanes) for (let j = 0; j < w.n; j++) if (rnd() < 0.86) out.push(k, way, -lane, j, rnd(), age, -w.holds[way > 0 ? 0 : 1] - j * 7 - 1.5 * rnd(), w.starts); });
  return new Float32Array(out);
}
export function carAt(car, t, J = GINZA_CARS) {
  const [, , , j, , age, q, starts] = car, C = J.cycle, cy = (((t - starts - age * C) % (4 * C)) + 4 * C) % (4 * C), go = cy - 2 * C - 0.8 - j * 0.75, come = C + J.comes[0] + J.comes[1] * j - cy;
  return go > 0 ? q + (go < 4.4 ? 1.3 * go * go : 25.168 + 11.4 * (go - 4.4)) : come > 0 ? q - (come < 4.4 ? 1.3 * come * come : 25.168 + 11.4 * (come - 4.4)) : q;
}
export const SHEEN = `
  vec3 lit(vec3 paint, vec3 n){
    float sh = sunShadow(vP + vec3(0.0, 0.0, 1.0)) * cloudShade(vP.xy);
    vec3 l = uAmb * mix(0.55, 0.86, clamp(n.z * 0.5 + 0.5, 0.0, 1.0)) + uSunCol * uSunK * (max(dot(n, uSun), 0.0) * 1.25 * sh + max(uSun.z, 0.0) * 0.12);
    return lin(paint * l) + lin(paint) * lampOf(vP.xy) * uWin.w * (0.10 + 0.22 * clamp(1.0 - abs(n.z), 0.0, 1.0)); }`;
export const CAR_PAINT = `
      vec3 paintOf(float h){ return h < 0.30 ? vec3(0.90) : h < 0.50 ? vec3(0.62, 0.64, 0.66) : h < 0.70 ? vec3(0.07, 0.07, 0.08) : h < 0.78 ? vec3(0.40) : h < 0.85 ? vec3(0.62, 0.09, 0.08) : h < 0.91 ? vec3(0.12, 0.22, 0.50) : h < 0.96 ? vec3(0.95, 0.70, 0.10) : vec3(0.10, 0.34, 0.24); }`;
export const CAR_BODY = `varying vec3 vP, vN, vC; varying float vT, vPart;` + SHEEN + `
      void main(){
        vec3 n = normalize(vN), c = lit(vC, n), e = vec3(0.0);
        if (vPart > 3.5) c = lit(vec3(0.035), n); else if (vPart > 2.5) { c = lin(vec3(0.4, 0.03, 0.02)); e = vec3(2.6, 0.10, 0.04); } else if (vPart > 1.5) { c = vec3(0.7); e = vec3(3.6, 3.2, 2.6); }
        else if (vPart > 0.5 && n.z < 0.6) c = mix(lit(vec3(0.05, 0.06, 0.08), n), min(lin(skyBase(vec3(n.xy, abs(n.z) + 0.3))), vec3(1.1)) * 0.35, 0.6 * (1.0 - 0.6 * n.z));   // glass
        e *= mix(0.2, 1.0, 1.0 - smoothstep(0.0, 0.10, uDay)) * (1.0 - smoothstep(0.35, 0.7, uDay));   // (in the low sun the film's glow would make lanterns of them)
        gl_FragColor = vec4(throughAir(c + e, vP, vT), 1.0); }`;
export const carFall = (VEX, z) => `vS = vec3(dot(uSun.xy, d), dot(uSun.xy, vec2(-d.y, d.x)), uSun.z); vec2 fall = uSun.z > 0.02 ? -vS.xy * min(${(1.55 * VEX).toFixed(3)} / uSun.z, 9.0) : vec2(0.0);   // where its roof's shadow falls
        vQ = position.xy * vec2(2.95, 1.55) + sign(position.xy) * max(sign(position.xy) * fall, 0.0); vP = vec3(at, ${z.toFixed(4)}) + turned(vec3(vQ, 0.0), d); vT = length(camOf(vP));`;
export const carShade = VEX => SHADE + `varying vec3 vP, vS; varying vec2 vQ; varying float vT;
      float through(vec3 lo, vec3 hi){ vec3 k = 1.0 / (vS + vec3(1e-4)), a = (lo - vec3(vQ, 0.0)) * k, b = (hi - vec3(vQ, 0.0)) * k, n = min(a, b), f = max(a, b); return min(min(f.x, f.y), f.z) - max(max(max(n.x, n.y), n.z), 0.0); }
      void main(){
        float hid = vS.z > 0.02 ? smoothstep(0.0, 0.45, max(through(vec3(-2.25, -0.88, 0.0), vec3(2.25, 0.88, ${(0.98 * VEX).toFixed(3)})), through(vec3(-1.35, -0.72, ${(0.98 * VEX).toFixed(3)}), vec3(0.85, 0.72, ${(1.52 * VEX).toFixed(3)})))) : 0.0;
        gl_FragColor = vec4(mix(shadeOf(vP, hid, 1.0 - smoothstep(-0.10, 0.55, length(max(abs(vQ) - vec2(2.05, 0.72), 0.0)))), vec3(1.0), airK(vT, 0.0)), 1.0); }`;
export function carsAt({ THREE, U, premul, FRAG, GLSL, VEX }, J = GINZA_CARS) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(CAR), 7), list = queue(J), ib = new THREE.InstancedInterleavedBuffer(list, 8), F = v => v.toFixed(1), V2 = a => `vec2(${a.map(x => x.toFixed(4)).join(', ')})`, W = J.ways.map(w => wayOf(w.pts));
  for (const [k, n, o] of [['position', 3, 0], ['aN', 3, 3], ['aPart', 1, 6]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, n, o));
  g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = list.length / 8;
  const WAY = GLSL + `attribute vec4 iA, iB;
      vec2 wayAt(float k, float s){ return ${W.map((w, i) => `${i < W.length - 1 ? `k < ${i}.5 ? ` : ''}(${w.glsl})`).join(' : ')}; }
      vec2 endsOf(float k){ return ${W.map((w, i) => `${i < W.length - 1 ? `k < ${i}.5 ? ` : ''}vec2(${(w.from + 3).toFixed(1)}, ${(w.to - 3).toFixed(1)})`).join(' : ')}; }
      vec3 turned(vec3 q, vec2 d){ return vec3(d * q.x + vec2(-d.y, d.x) * q.y, q.z); }
      bool drive(out vec2 at, out vec2 d){
        float t = uStill > 0.5 ? ${F(J.still)} : uClock, cy = mod(t - iB.w - iB.y * ${F(J.cycle)}, ${F(4 * J.cycle)}), j = iA.w, go = cy - ${F(2 * J.cycle + 0.8)} - j * 0.75, way = go > 0.0 ? go : max(${F(J.cycle + J.comes[0])} + ${J.comes[1].toFixed(2)} * j - cy, 0.0);
        float run = way < 4.4 ? 1.3 * way * way : 25.168 + 11.4 * (way - 4.4), s = iB.z + (go > 0.0 ? run : -run);   // it drives up at 11.4 m/s and brakes, stands, and moves off when those before it have
        float u = s * iA.y; vec2 e = endsOf(iA.x); if (u < e.x || u > e.y) return false;
        vec2 p0 = wayAt(iA.x, u - 1.4 * iA.y), p1 = wayAt(iA.x, u + 1.4 * iA.y); d = normalize(p1 - p0); at = ${V2(J.c)} + 0.5 * (p0 + p1) - vec2(-d.y, d.x) * iA.z; return true;   // from its back wheels to its front ones: it turns with the street
      }`;
  const mesh = new THREE.Mesh(g, once(U, J, () => new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: WAY + `attribute vec3 aN; attribute float aPart; varying vec3 vP, vN, vC; varying float vT, vPart;` + CAR_PAINT + `
      void main(){
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vec2 at, d; if (!drive(at, d)) return;
        vP = vec3(at, ${(UP.road * VEX).toFixed(4)}) + turned(position, d) * vec3(1.0, 1.0, ${VEX.toFixed(2)}); vN = turned(aN, d); vC = paintOf(iB.x); vPart = aPart;
        vec3 c = camOf(vP); vT = length(c); gl_Position = clipOf(c); }`,
    fragmentShader: FRAG + CAR_BODY,
    depthWrite: true, depthTest: true, ...premul,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = 5.42;
  const gs = new THREE.InstancedBufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); gs.setAttribute('iA', g.getAttribute('iA')); gs.setAttribute('iB', g.getAttribute('iB')); gs.instanceCount = g.instanceCount;
  const shade = new THREE.Mesh(gs, once(U, J.c, () => new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: WAY + LAID + `varying vec3 vP, vS; varying vec2 vQ; varying float vT;
      void main(){
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vec2 at, d; if (!drive(at, d)) return;
        ${carFall(VEX, UP.road * VEX)} gl_Position = laid(vP, 0.30); }`,
    fragmentShader: FRAG + carShade(VEX),
    ...shading(THREE),
  })));
  shade.frustumCulled = false; shade.renderOrder = 5.4255; mesh.add(shade);
  return { mesh, bytes: CAR.length * 4 + list.byteLength };
}
