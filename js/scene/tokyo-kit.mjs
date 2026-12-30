import { ROOF_SNOW } from './tokyo-calendar.mjs?v=1';

export const LIGHT = { flood: 0, window: 1, bulbs: 2, beacon: 3, road: 4, rooms: 5, street: 6, zebra: 6.5, screen: 7, board: 7.5 };
export const OVER = { by: 6, lens: 0.0002, near: 200, far: 400, mark: 100 };
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const nearer = (k, l) => OVER.by * soft(0, OVER.lens, k) * (1 - soft(OVER.near, OVER.far, l)) / Math.max(l, 1);
export const BANDS = [7, 0, 0];

const made = new WeakMap();
export function once(U, kind, make) { let m = made.get(U); if (!m) made.set(U, m = new Map()); if (!m.has(kind)) m.set(kind, make()); return m.get(kind); }
export const kindOf = (U, kind) => made.get(U)?.get(kind);

export function makeKit() {
  const P = [], N = [], C = [], E = [], I = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const kit = {
    spill: [],
    posts: [],
    over: false,
    tri(a, b, c, col, lit = [0, 0, 0], mode = 0) {
      const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n) || 1;
      for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...col); E.push(...lit, mode + (kit.over ? OVER.mark : 0)); }
    },
    quad(a, b, c, d, col, lit, mode) { kit.tri(a, b, c, col, lit, mode); kit.tri(a, c, d, col, lit, mode); },
    wash(a, b, c, d, col, lo, hi) { const k = E.length; kit.quad(a, b, c, d, col, lo, 0); [lo, lo, hi, lo, hi, hi].forEach((l, i) => { for (let j = 0; j < 3; j++) E[k + i * 4 + j] = l[j]; }); },
    mapped(a, b, c, d, col, [ea, eb, ec, ed], mode) { const k = E.length; kit.quad(a, b, c, d, col, ea, mode); [ea, eb, ec, ea, ec, ed].forEach((l, i) => { for (let j = 0; j < 3; j++) E[k + i * 4 + j] = l[j]; }); },
    loft(r0, z0, r1, z1, col, lit, mode, { top = true, bottom = false, topCol = col, topLit = [0, 0, 0] } = {}) {
      const n = r0.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; kit.quad([...r0[i], z0], [...r0[j], z0], [...r1[j], z1], [...r1[i], z1], col, lit, mode); }
      if (top) for (let i = 1; i < n - 1; i++) kit.tri([...r1[0], z1], [...r1[i], z1], [...r1[i + 1], z1], topCol, topLit, 0);
      if (bottom) for (let i = 1; i < n - 1; i++) kit.tri([...r0[0], z0], [...r0[i + 1], z0], [...r0[i], z0], col, lit, 0);
    },
    beam(a, b, w, col, lit = [0, 0, 0], mode = 0, gap = 0) { I.push(a[0], a[1], a[2], w, b[0], b[1], b[2], mode + (kit.over ? OVER.mark : 0), col[0], col[1], col[2], gap, lit[0], lit[1], lit[2], (I.length * 0.61803) % 1); },
    out: () => ({ P, N, C, E, I }),
    counts: () => ({ triangles: P.length / 9, members: I.length / 16, bytes: (P.length / 3) * 52 + I.length * 4 }),
  };
  return kit;
}
export const ring = (x, y, r, n, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 2 * Math.PI; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const turned = (x, y, a) => ([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
export const rect = (x, y, hx, hy, a = 0) => [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(turned(x, y, a));
export const chamfer = (x, y, h, c, a = 0) => [[-h + c, -h], [h - c, -h], [h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c]].map(turned(x, y, a));

export function kitMeshes(kit, { THREE, U, premul, FRAG, GLSL, VEX }) {
  const { P, N, C, E, I } = kit.out(), out = [];
  for (let i = 2; i < P.length; i += 3) P[i] *= VEX;
  for (let i = 0; i < I.length; i += 16) { I[i + 2] *= VEX; I[i + 6] *= VEX; }
  const LIT = `
    /* the day's light on a painted face: the sky, the sun with the city's shadows, a little thrown back from the ground */
    vec3 dayLit(vec3 paint, vec3 p, vec3 n){
      float lowSun = 1.0 - smoothstep(0.05, 0.35, uSun.z), sh = sunShadow(p + n * 6.0) * cloudShade(p.xy);
      vec3 l = uAmb * mix(0.60, 0.84, clamp(n.z * 0.5 + 0.5, 0.0, 1.0)) + uSunCol * uSunK * (max(dot(n, uSun), 0.0) * mix(1.12, 1.6, lowSun) * sh + max(uSun.z, 0.0) * 0.14);
      vec3 c = lin(paint * l);
      float sf = clamp(dot(n, uSun) * 3.0, 0.0, 1.0);
      return c * mix(vec3(1.0), mix(mix(mix(vec3(0.92, 0.82, 0.92), vec3(0.88, 0.91, 0.98), uDawn), mix(vec3(0.74, 0.70, 1.02), vec3(0.78, 0.84, 1.00), uDawn), smoothstep(1400.0, 3200.0, length(p - uCamPos))), mix(vec3(1.10, 0.98, 0.86), vec3(1.04, 0.99, 0.95), uDawn), sf), uTwi * (1.0 - uOver) * uDay);
    }
    vec3 paintOf(vec3 rgb, float z){ if (rgb.r < 6.5) return rgb; float k = max(floor(z / ${(47.57 * VEX).toFixed(2)}), 0.0); return mod(k, 2.0) < 0.5 ? vec3(0.90, 0.29, 0.10) : vec3(0.80, 0.79, 0.76); }
    float breathe(float ph){ return uStill > 0.5 ? 1.0 : 0.25 + 0.75 * smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(uClock * 2.6 + ph * 6.2832)); }
    float nightOf(){ return 1.0 - smoothstep(0.35, 0.7, uDay); }`;
  const ON = `
    /* what stands on a wide roof close under the eye (OVER): is this vertex of it, and how much nearer it is tested */
    float isOver(float mode){ return step(${(OVER.mark / 2).toFixed(1)}, mode); }
    float nearer(vec3 c){ float l = length(c); return ${OVER.by.toFixed(1)} * smoothstep(0.0, ${OVER.lens.toFixed(5)}, uLensK) * (1.0 - smoothstep(${OVER.near.toFixed(1)}, ${OVER.far.toFixed(1)}, l)) / max(l, 1.0); }
    `;
  const SHOWN = `
    /* bars and gaps of half a step each, u steps along them, seen through a pixel w steps wide: finer than a pixel they are their own mean, and never crawl */
    float barsAt(float u, float w){ w = max(w, 1e-4); vec2 q = u + vec2(-0.5, 0.5) * w, i = floor(q) * 0.5 + min(fract(q), 0.5); return clamp((i.y - i.x) / w, 0.0, 1.0); }
    /* what a screen shows: four slow films of light, one after another, no word and no picture in them. p: from its middle, its height 1; k: which film, s: whose, t: seconds */
    vec3 filmOf(vec2 p, float k, float s, float t){
      float h = h2(vec2(s * 3.7, k)), kind = mod(k + floor(s * 7.0), 4.0); vec3 a = neonOf(h), b = neonOf(fract(h + 0.37)), w = vec3(1.0, 0.95, 0.86);
      if (kind < 0.5) { float d = length(p - vec2(0.34 * sin(t * 0.21 + s * 6.0), 0.10 * cos(t * 0.17))); return mix(mix(b * 0.45, a, clamp(p.y + 0.5, 0.0, 1.0)), w, 1.0 - smoothstep(0.17, 0.23, d)) + a * 0.35 * exp(-d * 4.0); }
      if (kind < 1.5) { float x = p.x * 7.0 + 40.0, i = floor(x), up = 0.45 + 0.34 * sin(t * 0.55 + i * 1.9 + s * 9.0); return mix(a * 0.16, mix(a, mix(b, w, 0.35), up), (1.0 - smoothstep(up - 0.02, up + 0.02, p.y + 0.5)) * smoothstep(0.04, 0.12, fract(x)) * (1.0 - smoothstep(0.88, 0.96, fract(x)))); }
      if (kind < 2.5) { float d = length(p + vec2(0.18, 0.12)); return mix(b * 0.30, mix(a, w, 0.25), 0.5 + 0.5 * cos(d * 15.0 - t * 1.1)) * (1.15 - 0.5 * d); }
      float r = p.y - 0.20 * sin(p.x * 2.6 + t * 0.45 + s * 5.0) - 0.07 * sin(p.x * 6.1 - t * 0.6); return b * (0.22 + 0.25 * (p.y + 0.5)) + mix(a, w, exp(-abs(r) * 16.0)) * exp(-abs(r) * 5.0) * 1.25;
    }
    /* a board: a disc, a slant, bands, rings from a corner, or a round in the middle */
    vec3 boardAt(vec2 q, float wide, float s, vec3 c){
      vec2 p = (q - 0.5) * vec2(wide, 1.0); float k = floor(s * 5.0), side = fract(s * 13.7) < 0.5 ? -1.0 : 1.0, w = max(fwidth(p.x) + fwidth(p.y), 1e-3), f; vec3 pale = mix(c, vec3(1.0, 0.96, 0.88), 0.80), deep = c * 0.55;
      if (k < 0.5) f = length(p - vec2(side * wide * 0.26, -0.18)) - 0.46; else if (k < 1.5) f = p.x * side * 0.7 + p.y - 0.06; else if (k < 2.5) f = abs(abs(p.y - 0.10) - 0.17) - 0.075; else if (k < 3.5) f = abs(fract(length(p - vec2(side * wide * 0.5, -0.5)) * 2.6) - 0.5) - 0.25; else f = length(p) - 0.27;
      if (k > 0.5 && k < 1.5) w *= 1.2; return mix(mix(c, deep, 0.7 * (1.0 - smoothstep(-0.5, 0.1, p.y))), pale, 1.0 - smoothstep(-w, w, f * (k > 2.5 && k < 3.5 ? 0.38 : 1.0))); }
    /* the mean of what the screen s shows, for the street before it */
    vec3 toneOf(float s){ float t = uStill > 0.5 ? 4.0 : uClock + s * 31.0, k = floor(t / 9.0), f = smoothstep(7.5, 9.0, mod(t, 9.0)), h = h2(vec2(s * 3.7, k)), g = h2(vec2(s * 3.7, k + 1.0)); return mix(neonOf(h) + neonOf(fract(h + 0.37)), neonOf(g) + neonOf(fract(g + 0.37)), f) * 0.5; }
    vec3 spillAt(vec2 g){ vec3 o = vec3(0.0); vec2 d;${kit.spill.map(([x, y, r, s, k]) => ` d = g - vec2(${x.toFixed(1)}, ${y.toFixed(1)}); o += toneOf(${s.toFixed(2)}) * (${k.toFixed(2)} * exp(-dot(d, d) / ${(r * r).toFixed(1)}));`).join('')} return o; }
    vec3 screenAt(vec2 q, float wide, float s){
      float t = uStill > 0.5 ? 4.0 : uClock + s * 31.0, k = floor(t / 9.0), f = smoothstep(7.5, 9.0, mod(t, 9.0)); vec2 p = (q - 0.5) * vec2(wide, 1.0), e = min(q, 1.0 - q) * vec2(wide, 1.0);
      return mix(filmOf(p, k, s, t), filmOf(p, k + 1.0, s, t), f) * smoothstep(0.0, 0.02, min(e.x, e.y)); }`;
  if (P.length) {
    const g = new THREE.BufferGeometry();
    for (const [k, v, n] of [['position', P, 3], ['aN', N, 3], ['aC', C, 3], ['aE', E, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.Mesh(g, once(U, 'solid', () => new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: GLSL + ON + `attribute vec3 aN, aC; attribute vec4 aE; varying vec3 vP, vN, vC; varying vec4 vE; varying float vT;
        void main(){ vec3 c = camOf(position); float over = isOver(aE.w); vP = position; vN = aN; vC = aC; vE = vec4(aE.rgb, aE.w - over * ${OVER.mark.toFixed(1)}); vT = length(c); gl_Position = clipOf(over > 0.5 ? c * (1.0 - nearer(c)) : c); }`,
      fragmentShader: FRAG + LIT + SHOWN + `varying vec3 vP, vN, vC; varying vec4 vE; varying float vT; uniform float uPale;
        void main(){
          if (limbCut(vP) < 0.5) discard;
          vec3 n = normalize(vN), paint = paintOf(vC, vP.z), own = vE.rgb; if (vE.a > 7.25) { paint = boardAt(vE.rg, floor(vE.b) / 100.0, fract(vE.b), vC); own = lin(paint) * mix(0.20, 1.35, nightOf()); }
          if (vE.a > 6.25 && vE.a < 6.75) { float k = barsAt(vE.r / vE.g, fwidth(vE.r / vE.g)); paint = mix(vec3(0.27, 0.275, 0.285), paint, k); own = vec3(0.030, 0.027, 0.022) * k; } float nt = nightOf(), shine = nt * uWin.w, lie = 0.0;
          if (uSnow > 0.0) { lie = snowLies() * smoothstep(0.35, 0.8, n.z) * mix(0.30 + 0.30 * vn2(vP.xy / 3.0), 0.94, smoothstep(0.30, 0.42, max(paint.r, paint.b))); paint = mix(paint, vec3(0.90, 0.93, 1.0), lie); }   // on what looks up; on the asphalt only here and there
          vec3 c = dayLit(paint, vP, n), e = own;
          if ((vE.a > 0.5 && vE.a < 1.5) || (vE.a > 4.5 && vE.a < 5.5)) {   // windows: storeys of about 4 m, bays of 3 m along the wall
            vec2 t = normalize(vec2(-n.y, n.x) + 1e-5), cell = vec2(dot(vP.xy, t) / 3.0, vP.z / ${(4.2 * VEX).toFixed(2)}), f = fract(cell), fw = fwidth(cell);
            float st = vE.a < 1.5 ? vE.a - 1.0 : 0.0, far = smoothstep(0.4, 1.0, max(fw.x, fw.y));   // st: the stone round each window
            float w = smoothstep(0.08 + st - fw.x, 0.08 + st + fw.x, f.x) * (1.0 - smoothstep(0.92 - st - fw.x, 0.92 - st + fw.x, f.x)) * smoothstep(0.26 + st * 0.6 - fw.y, 0.26 + st * 0.6 + fw.y, f.y) * (1.0 - smoothstep(0.92 - fw.y, 0.92 + fw.y, f.y));
            w = mix(w, 0.55 * (1.0 - 2.4 * st), far) * (1.0 - abs(n.z));
            c = mix(c, lin(uAmb * vec3(0.30, 0.36, 0.42) + uSunCol * uSunK * 0.05), w * 0.8);
            if (st > 0.01) c = mix(c, lin(skyBase(normalize(vec3(n.xy, 0.35)))), w * 0.16 * uDay);   // its glass holds a little of the sky
            e = e * w * mix(0.55, 1.2, h2(floor(cell))) * (st > 0.01 ? mix(2.2 * step(0.55, h2(floor(cell) + 5.3)), 1.0, far) : 1.0) + vE.rgb * (st > 0.01 ? 0.04 : 0.10);
            if (vE.a > 4.5) {   // offices: at the golden hour they are lit before the sun is down, as many of them as work at that hour (as in the picture the owner picked)
              vec2 rm = vec2(floor(cell.x * 0.5), floor(cell.y)); float gold = smoothstep(0.1, 0.8, uTwi) * (1.0 - uOver) * (1.0 - nt);
              e = vE.rgb * w * step(h2(rm + 3.7), h2(vec2(rm.y, 5.1)) < 0.3 ? 0.88 : mix(0.34, uWin.x, gold)) * mix(mix(0.30, 0.60, gold), 1.0, h2(rm + 9.2));
              shine = max(shine, 1.2 * gold); nt = max(nt, 0.62 * gold);
            }
          } else if (vE.a > 7.25) shine = 1.0;
          else if (vE.a > 6.75) {   // a screen: dark glass, and its light, as strong as a white wall in the sun by day
            c = lin(vec3(0.035, 0.037, 0.042) * (uAmb + uSunCol * uSunK * 0.4)); e = screenAt(vE.rg, vC.r, vE.b) * mix(0.62, 1.25, nt); shine = 1.0;
          } else if (vE.a > 5.5) {
            vec2 g = vP.xy; c *= 0.90 + 0.11 * vn2(g * 1.7) + 0.08 * vn2(g / 7.0); c += lin(paint) * lampOf(g) * uWin.w * mix(0.42 + 0.40 * vn2(g / 11.0), 0.62 * poolsAt(g), uWay) * mix(1.0, 0.22, lie) / 0.45; c += lin(paint) * spillAt(g) * uWin.w * nt;
            if (uWet > 0.01) {
              vec3 d = normalize(bend(vP) - uCamPos); vec2 f2 = normalize(d.xy), s2 = vec2(-f2.y, f2.x); float fr = 0.05 + 0.95 * pow(clamp(1.0 + d.z, 0.0, 1.0), 4.0), rip = (vn2(g * 0.9 + uClock * 0.8) - 0.5) * 1.1;
              float dr = vn2(vec2((dot(g, s2) + rip) / 2.3, dot(g, f2) / 38.0)), pud = smoothstep(0.40, 0.62, vn2(g / 3.1 + 5.0));
              vec3 nc = mix(vec3(1.0, 0.66, 0.36), neonOf(h2(floor(vec2((dot(g, s2) + rip) / 4.6, dot(g, f2) / 70.0)))), 0.42);
              c = mix(c, c * 0.55 + lin(skyBase(reflect(d, vec3(0.0, 0.0, 1.0)))) * fr, uWet); c += nc * smoothstep(0.38, 0.86, dr) * mix(0.30, 1.0, pud) * (0.30 + 1.3 * fr) * uWin.w * uWet * nt / 0.45;
            }
          } else if (vE.a > 2.5) e *= breathe(vC.r);
          c = c * mix(1.0, 0.45, nt) + e * shine; if (uRoofK > 0.004 && vE.a > 5.75 && vE.a < 6.25 && vP.z < 0.04) c = flatRoofs(c, vP.xy, builtOf(texture2D(uCov, cityUV(vP.xy))), vn2(vP.xy / 23.0 + 3.0));   // (the lowest sheet: tokyo-street.mjs floor)
  #ifdef WAYS
          if (uWay * uLow > 0.004 && vE.a > 5.75 && vE.a < 6.25 && vP.z < 0.04) { float win; vec3 low = lowTown(vP.xy, normalize(bend(vP) - uCamPos), win); c = mix(c, lin(low * (uAmb * 0.66 + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.12 + 0.10))) * mix(1.0, 0.45, nt) + (lampOf(vP.xy) * 0.18 + vec3(0.06, 0.045, 0.027)) * win * uWin.w, uWay * uLow); }   // and where the small houses are not there, the town that is painted for them
  #endif
          if (lie > 0.0) c += (vP.z > 9.0 ? ${ROOF_SNOW} : snowNight()) * lie;   // (over the street: a roof, and what stands on it)
          gl_FragColor = vec4(houseAir(c, vP, vT), 1.0);
        }`,
      depthWrite: true, depthTest: true, ...premul,
    })));
    m.frustumCulled = false; m.renderOrder = 5.42; out.push(m);
  }
  if (I.length) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(I), 16);
    ['iA', 'iB', 'iC', 'iE'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, 4 * i)));
    g.instanceCount = I.length / 16;
    const m = new THREE.Mesh(g, once(U, 'strokes', () => new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: GLSL + ON + `attribute vec4 iA, iB, iC, iE; varying vec3 vP, vS, vV; varying vec4 vC, vE, vK; varying float vT;
        void main(){
          vec3 a = camOf(iA.xyz), b = camOf(iB.xyz);
          vec3 p = mix(iA.xyz, iB.xyz, position.x), c = mix(a, b, position.x);
          if (min(a.z, b.z) < NEAR_M || min(limbCut(iA.xyz), limbCut(iB.xyz)) < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 da = devOf(a), db = devOf(b), d = db - da; float L = length(d); d = L > 1e-3 ? d / L : vec2(1.0, 0.0);
          float over = isOver(iB.w), mode = iB.w - over * ${OVER.mark.toFixed(1)}, lamp = mode > 1.5 && mode < 2.5 ? 1.0 : 0.0;
          float w = iA.w * lensScale(c) * uLens.z, wpx = max(w, mix(1.15, max(min(2.1 * lensSwell(c) * RING_K, 0.62 * iC.a * lensScale(c) * uLens.z / uDpr), 0.9), lamp) * uDpr), hw = 0.5 * wpx + 0.75 * uDpr;   // a lamp: a point of its own, smaller where the next one stands close
          vec2 dv = mix(da, db, position.x) + vec2(-d.y, d.x) * position.y * hw + d * (position.x * 2.0 - 1.0) * min(0.5 * wpx, 0.4 * uDpr);
          vec3 eye = normalize(uCamPos - bend(p)), ax = normalize(iB.xyz - iA.xyz + vec3(0.0, 0.0, 1e-4));
          vS = normalize(cross(eye, ax) + 1e-5); vV = eye; vP = p; vT = length(c); vC = iC; vE = vec4(iE.rgb, mode);
          vK = vec4(position.y * hw, 0.5 * wpx, min(1.0, w / wpx), position.x * length(iB.xyz - iA.xyz) + iE.a * 40.0);
          gl_Position = clipAs(dv, over > 0.5 ? c * (0.9996 - 1.0 / c.z - nearer(c)) : c * (0.9996 - 1.0 / c.z));
        }`,
      fragmentShader: FRAG + LIT + `varying vec3 vP, vS, vV; varying vec4 vC, vE, vK; varying float vT;
        void main(){
          float e = 1.0 - smoothstep(vK.y - 0.5 * uDpr, vK.y + 0.5 * uDpr, abs(vK.x)), a = e * vK.z;
          float mode = vE.a, nt = nightOf(), on = nt * uWin.w;
          vec3 lamp = vec3(0.0);
          if (mode > 1.5 && mode < 2.5) {   // a string of lamps along the cable, never dimmed to nothing far off
            float s = vK.w / max(vC.a, 1.0), fs = fwidth(s), d = abs(fract(s) - 0.5);
            float ac = vK.x / max(vK.y, 0.5), bulb = mix(exp(-d * d / (0.005 + fs * fs * 0.35) - ac * ac * 2.4) * 3.0, 0.34, smoothstep(0.25, 0.7, fs));   // each lamp by itself; where they stand closer than the pixels, a dim line
            lamp = vE.rgb * bulb * on * e * max(vK.z, 0.75) * mix(0.45, 1.0, clamp(RING_K, 0.0, 1.0));
          }
          if (a < 0.003 && lamp.r + lamp.g + lamp.b < 0.003) discard;
          float s = clamp(vK.x / max(vK.y, 0.5), -1.0, 1.0) * 0.85; vec3 n = normalize(vS * s + vV * sqrt(1.0 - s * s));
          vec3 c = dayLit(paintOf(vC.rgb, vP.z), vP, n) * mix(1.0, 0.45, nt);
          if (mode < 0.5) c += vE.rgb * on * (0.75 + 0.35 * n.z); else if (mode > 2.5) c += vE.rgb * breathe(vK.w) * on;
          gl_FragColor = vec4(throughAir(c, vP, vT) * a + lamp * (1.0 - airK(vT, vP.z)), a);
        }`,
      depthWrite: false, depthTest: true, ...premul,
    })));
    m.frustumCulled = false; m.renderOrder = 5.432; out.push(m);
  }
  return out;
}

export function treeSpots({ parkAt, landAt, builtAt }, [cx, cy, r], { step = 10, cap = 9000 } = {}) {
  const out = [], h = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = Math.floor((cx - r) / step); i <= (cx + r) / step; i++) for (let j = Math.floor((cy - r) / step); j <= (cy + r) / step; j++) {
    const x = (i + 0.5 + (h(i, j, 1) - 0.5) * 0.9) * step, y = (j + 0.5 + (h(i, j, 2) - 0.5) * 0.9) * step;
    if (out.length >= cap * 5 || Math.hypot(x - cx, y - cy) > r || parkAt(x, y) < 0.45 || landAt(x, y) < 5 || builtAt(x, y)) continue;
    const wood = h(Math.floor(x / 60), Math.floor(y / 60), 3) > 0.22; if (!wood && h(i, j, 4) > 0.25) continue;
    out.push(x, y, 3.4 + 2.4 * h(i, j, 5), 6.5 + 5.5 * h(i, j, 6), h(i, j, 7));
  }
  return out;
}
export const SHADE = `
  vec3 shadeOf(vec3 p, float hid, float touch){
    float low = 1.0 - smoothstep(0.05, 0.35, uSun.z), sh = sunShadow(p + vec3(0.0, 0.0, 6.0)) * cloudShade(p.xy);   // (asked where dayLit asks)
    vec3 A = uAmb * 0.84, D = uSunCol * uSunK * max(uSun.z, 0.0), was = max(A + D * (mix(1.12, 1.6, low) * sh + 0.14), 1e-3), now = (A + D * 0.14) * (1.0 - 0.75 * touch) + D * mix(1.12, 1.6, low) * sh * (1.0 - hid * smoothstep(0.0, 0.05, uSun.z)) * (1.0 - touch);
    vec3 day = pow(was, vec3(2.2)); float lamps = 0.22 * uWin.w; return (day * pow(now / was, vec3(2.2)) + lamps * (1.0 - 0.75 * touch)) / (day + lamps);
  }
  /* a line 2 w metres wide, x metres from its middle, seen through a pixel px metres wide: thinner than a pixel it is as much paler */
  float lineAt(float x, float w, float px){ float h = max(w, 0.5 * px); return (1.0 - smoothstep(h - 0.5 * px, h + 0.5 * px, abs(x))) * w / h; }`;
export const LAID = `
  vec4 laid(vec3 p, float up){ vec3 c = camOf(p); vec4 a = clipOf(c), b = clipOf(c * (1.0 - up / max(uCamPos.z - p.z, 2.0 * up))); a.z = b.z / b.w * a.w; return a; }`;
export const shading = THREE => ({ transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, depthTest: true });
export function treeMesh(list, { THREE, U, premul, FRAG, GLSL, VEX, round = 1, near = false }) {
  const MID = near ? 0.66 : 0.56, HALF = near ? 0.35 : 0.46;
  const b = new THREE.IcosahedronGeometry(1, round), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', b.getAttribute('position'));
  if (near) { const P = Array.from(b.getAttribute('position').array), at = (i, z) => [Math.cos(i * Math.PI / 3) * 3, Math.sin(i * Math.PI / 3) * 3, z]; for (let i = 0; i < 6; i++) P.push(...at(i, 0), ...at(i + 1, 0), ...at(i + 1, 1), ...at(i, 0), ...at(i + 1, 1), ...at(i, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); }
  const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 5); g.setAttribute('iT', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iS', new THREE.InterleavedBufferAttribute(ib, 1, 4)); g.instanceCount = list.length / 5;
  const m = new THREE.Mesh(g, once(U, near ? 'trees near' : 'trees', () => new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + `attribute vec4 iT; attribute float iS; varying vec3 vP, vN; varying float vT, vS, vH; varying vec2 vC;   // vC: across and up its crown as the eye sees it, the outline at 1
      void main(){ vec3 q = normalize(position); float w = 1.0 + 0.22 * sin(q.x * 5.0 + iS * 40.0) * cos(q.y * 6.0 + iS * 17.0), hh = iT.w;
        vP = vec3(iT.xy + q.xy * iT.z * w, (hh * ${MID} + q.z * hh * ${HALF} * w) * ${VEX.toFixed(3)}); vN = normalize(q * vec3(1.0, 1.0, 1.3)); vS = iS; vH = q.z;${near ? `
        if (length(position.xy) > 2.0) { vP = vec3(iT.xy + position.xy / 3.0 * iT.z * mix(0.085, 0.055, position.z), position.z * hh * 0.56 * ${VEX.toFixed(3)}); vN = vec3(position.xy / 3.0, 0.0); vH = -9.0; }` : ''}
        vec3 to = uCamPos - vec3(iT.xy, hh * ${(MID * VEX).toFixed(4)}); to = normalize(vec3(to.xy / iT.z, to.z / (hh * ${(HALF * VEX).toFixed(4)}))); vec3 rt = normalize(vec3(-to.y, to.x, 0.0)); vC = vec2(dot(q, rt), dot(q, cross(to, rt)));
        vec3 c = camOf(vP); vT = length(c); gl_Position = clipOf(c); }`,
    fragmentShader: FRAG + `varying vec3 vP, vN; varying float vT, vS, vH; varying vec2 vC; uniform float uPale;
      /* a bare crown's wood as the eye sees it (p: vC; s: the tree's own number; pw: a pixel's share of the crown): a stem, limbs that rise from it, twigs. Lines of height less so much for each step out from the
         stem; none is drawn thinner than a pixel, and the finest go first with the distance */
      float woodLine(float y, float n, float off, float t, float pw){ return smoothstep(1.0 - t - 1.5 * n * pw, 1.0 - t * 0.4 - 0.75 * n * pw, abs(fract(y * n + off) - 0.5) * 2.0); }
      float woodOf(vec2 p, float s, float pw){
        float y = p.y * 0.5 + 0.5, x = p.x / sqrt(max(1.0 - p.y * p.y, 0.05)), a = abs(x), r = step(0.0, x), wob = 0.14 * (vn2(vec2(x * 3.0 + s * 40.0, y * 5.0 + s * 17.0)) - 0.5);
        float stem = (1.0 - smoothstep(0.02 + pw * 0.4, 0.045 + pw, abs(x + 0.14 * (vn2(vec2(y * 3.0 + s * 50.0, 1.0)) - 0.5)))) * (1.0 - smoothstep(0.72, 0.90, y)), limbs = woodLine(y - 0.62 * a + wob, 4.3, s * 7.0 + r * 0.41, 0.15 * (1.0 - a * 0.7), pw) * step(0.14, y);
        float twigs = woodLine(y - 1.7 * a + wob, 6.5, s * 3.0 + r * 0.23, 0.07, pw) * smoothstep(0.10, 0.22, a) * (1.0 - smoothstep(0.034, 0.070, pw)), fine = woodLine(y + 0.55 * a + wob, 7.5, s * 13.0, 0.06, pw) * smoothstep(0.12, 0.30, a) * (1.0 - smoothstep(0.018, 0.036, pw));
        return max(max(stem, limbs), max(twigs * 0.75, fine * 0.65)) * step(length(p), 0.74 + 0.26 * vn2(vec2(atan(p.y, p.x) * 3.5 + 9.0, s * 31.0)));   // its outline is ragged
      }
      void main(){
        float pw = length(vec2(dFdx(vC.y), dFdy(vC.y))), wood = 0.0;${near ? `
        if (vH < -5.0) { float ts = sunShadow(vP + vec3(0.0, 0.0, 6.0)) * cloudShade(vP.xy); vec3 bark = vec3(0.34, 0.29, 0.25) * (0.85 + 0.3 * vn2(vec2(atan(vN.y, vN.x) * 5.0, vP.z * 1.3)));   // the trunk, darker under its crown
          gl_FragColor = vec4(throughAir(lin(bark * (uAmb * 0.42 + uSunCol * uSunK * max(dot(normalize(vN), uSun), 0.0) * 0.7 * ts)) + lin(bark) * lampOf(vP.xy) * uWin.w * 0.25, vP, vT), 1.0); return; }` : ''}
        vec3 n = normalize(vN); float leaf = vn2(vP.xy * 0.9 + vP.z * 0.7) * 0.6 + vn2(vP.xz * 1.7 + 3.0) * 0.4, by = 1.0 - smoothstep(200.0, 480.0, vT);
        float ginkgo = step(0.90, vS), kind = fract(vS * 13.7), its = fract(vS * 47.3), sheds = max(ginkgo, step(kind, 0.30)), bloom = itsTurn(uBlossom, its) * step(kind, 0.62) * (1.0 - ginkgo), bare = sheds * (1.0 - max(itsTurn(uSeason.z, its), bloom));   // three in ten shed their leaves, and every ginkgo; six in ten are cherries, and in flower a crown is full
        if (by > 0.0) { float fine = vn2(vP.xy * 3.1 + vP.z * 2.3) * 0.55 + vn2(vP.xz * 5.3 + 9.0) * 0.45; if (vn2(vP.xy * 0.8 + vP.z * 0.6 + 5.0) < bare * 1.4 - 0.2) { wood = 1.0; if (woodOf(vC, its, pw) < 0.42 * by) discard; } else if (dot(n, normalize(uCamPos - bend(vP))) < by * (0.10 + 0.62 * fine)) discard; leaf = mix(leaf, leaf * 0.55 + fine * 0.50, by); }   // close by its outline is leaves, not a ball's; where they are down, the wood and the air between
        vec3 green = mix(vec3(0.19, 0.29, 0.18), vec3(0.30, 0.38, 0.20), vS) * mix(0.62, 1.22, leaf); green = crownBy(green, sheds, max(ginkgo, step(0.5, fract(vS * 31.1))), its, mix(0.62, 1.22, leaf)); green = mix(green, vec3(0.47, 0.41, 0.36) * mix(0.80, 1.05, leaf), wood * by);
        if (uBlossom > 0.0) green = mix(green, mix(vec3(0.93, 0.66, 0.74), vec3(0.98, 0.86, 0.90), fract(vS * 7.3)) * mix(0.80, 1.10, leaf), bloom);
        float lie = uSnow > 0.0 ? smoothstep(0.05, 0.55, n.z) * snowLies() : 0.0; green = mix(green, vec3(0.93, 0.95, 1.0), lie * 0.92);
        float sh = sunShadow(vP + vec3(0.0, 0.0, 6.0)) * cloudShade(vP.xy);
        vec3 l = uAmb * mix(0.34, 0.84, clamp(vH * 0.5 + 0.5, 0.0, 1.0)) + uSunCol * uSunK * (max(dot(n, uSun), 0.0) * 1.2 * sh + max(uSun.z, 0.0) * 0.10);
        vec3 c = lin(green * l * (1.0 + 0.7 * uTwi * (1.0 - uOver))) * mix(vec3(1.0), vec3(1.06, 0.96, 0.90), uTwi * uDay * (1.0 - uOver));
        c += lampOf(vP.xy) * clamp(occAt(vP.xy).x * 1.6, 0.05, 1.0) * uWin.w * (1.0 - clamp(vH, 0.0, 1.0)) * 0.10;   // the street lamps under them
        float glow_ = mix(0.25, 1.35, clamp(vH * 0.5 + 0.5, 0.0, 1.0)) * mix(0.6, 1.4, leaf);
        glow_ *= mix(1.0, 0.2, fromAbove() * uAmber * (1.0 - snowLies()));   // on a way and in a fall by the amber night as dark as the wood they stand in (tokyo-relight.mjs crowns_), or they lay on it like pebbles
        c += vec3(0.0085, 0.0118, 0.0125) * uCityGlow * (1.0 - smoothstep(0.02, 0.4, uDay)) * glow_;   // by night the city's glow on their crowns
        c += mix(snowNight(), vec3(0.012, 0.034, 0.037) * uWin.w * (1.0 - uDay), uPale) * lie;   // on a way by the amber night the snow on a crown has the tone of the snowed wood round it, or these trees lay in it as a round patch of pale dots
        gl_FragColor = vec4(throughAir(c, vP, vT), 1.0);
      }`,
    depthWrite: true, depthTest: true, ...premul,
  })));
  m.frustumCulled = false; m.renderOrder = 5.42; return m;
}
export function treeShades(trees, posts, { THREE, U, FRAG, GLSL, VEX }) {
  const n = trees.length / 5, out = [], at = new Map(), S = 24, most = 14 + 2 * trees.reduce((m, v, i) => (i % 5 === 2 && v > m ? v : m), 0), far = Math.ceil(most / S); for (let i = 0; i < n; i++) { const k = `${Math.floor(trees[5 * i] / S)},${Math.floor(trees[5 * i + 1] / S)}`; if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
  for (let i = 0; i < n; i++) {
    const [x, y, r, h, s] = trees.slice(5 * i, 5 * i + 5), by = [], near = []; for (let a = -far; a <= far; a++) for (let b = -far; b <= far; b++) near.push(...(at.get(`${Math.floor(x / S) + a},${Math.floor(y / S) + b}`) || [])); near.sort((a, b) => a - b);
    for (const j of near) { const dx = trees[5 * j] - x, dy = trees[5 * j + 1] - y, d = Math.hypot(dx, dy); if (j !== i && d < r + trees[5 * j + 2] + 14) by.push([d, dx, dy, trees[5 * j + 2], trees[5 * j + 3] * VEX]); }
    by.sort((a, b) => a[0] - b[0]); out.push(x, y, r, h, s); for (let k = 0; k < 4; k++) out.push(...(by[k] ? by[k].slice(1) : [0, 0, 0, 1]));
  }
  for (const [x, y, h, w] of posts) out.push(x, y, w, h, -1, ...Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? 1 : 0)));
  const g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(out), 21); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  for (const [k, size, at] of [['iT', 4, 0], ['iS', 1, 4], ['iA', 4, 5], ['iB', 4, 9], ['iC', 4, 13], ['iD', 4, 17]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, size, at)); g.instanceCount = out.length / 21;
  const m = new THREE.Mesh(g, once(U, 'tree shades', () => new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + LAID + `attribute vec4 iT, iA, iB, iC, iD; attribute float iS; varying vec3 vP; varying vec2 vG; varying float vT; flat out vec4 vI, vA, vB, vC, vD;   // vG: from its foot, away from the Sun and across; vI: itself; vA to vD: its neighbours
      void main(){ float hh = iT.w * ${VEX.toFixed(3)}, r = iT.z * 1.15, l = max(length(uSun.xy), 1e-3), run = min(l / max(uSun.z, 0.02), 6.0); vec2 d = -uSun.xy / l, e = vec2(-d.y, d.x); mat2 T = mat2(d.x, e.x, d.y, e.y);
        vG = vec2(mix(-r, hh * 1.01 * run + r, position.x * 0.5 + 0.5), position.y * max(r, 0.6)); vI = vec4(iT.z, hh, run, iS); vA = vec4(T * iA.xy, iA.zw); vB = vec4(T * iB.xy, iB.zw); vC = vec4(T * iC.xy, iC.zw); vD = vec4(T * iD.xy, iD.zw);
        vP = vec3(iT.xy + d * vG.x + e * vG.y, 0.33); vT = length(camOf(vP)); gl_Position = laid(vP, 0.72); }`,
    fragmentShader: FRAG + SHADE + `varying vec3 vP; varying vec2 vG; varying float vT; flat in vec4 vI, vA, vB, vC, vD;
      /* how much of a crown lies between a point of the ground and the Sun: nought beside it, about one through its middle. g: the point, from the trunk's foot; t: the crown's radius, the tree's height */
      float crownAt(vec2 g, vec2 t){ vec3 k = 1.0 / vec3(t.x, t.x, 0.35 * t.y), s = normalize(vec3(-vI.z, 0.0, 1.0)) * k, o = vec3(g, -0.66 * t.y) * k; float a = dot(s, s), b = dot(o, s), q = b * b - a * (dot(o, o) - 1.0); return q > 0.0 ? sqrt(q) / (a * t.x) : 0.0; }
      void main(){
        float r = vI.x, hh = vI.y, end = hh * vI.z, px = 0.7 * length(fwidth(vP.xy)), hid = 0.0, touch = 0.0;
        if (vI.w < -0.5) { hid = max(lineAt(vG.y, 0.11, px) * step(0.0, vG.x) * step(vG.x, end), 1.0 - smoothstep(r - 0.5 * px, r + 0.5 * px, length((vG - vec2(end, 0.0)) * vec2(1.0 / max(1.0, vI.z), 1.0)))); touch = 0.8 * (1.0 - smoothstep(0.08, 0.40, length(vG))); }   // a post, and its lamp
        else {
          float own = crownAt(vG, vI.xy), by = max(max(crownAt(vG - vA.xy, max(vA.zw, 1e-3)) * step(0.01, vA.z), crownAt(vG - vB.xy, max(vB.zw, 1e-3)) * step(0.01, vB.z)), max(crownAt(vG - vC.xy, max(vC.zw, 1e-3)) * step(0.01, vC.z), crownAt(vG - vD.xy, max(vD.zw, 1e-3)) * step(0.01, vD.z)));
          float its = fract(vI.w * 47.3), sheds = max(step(0.90, vI.w), step(fract(vI.w * 13.7), 0.30)), bare = sheds * (1.0 - itsTurn(uSeason.z, its));
          float leaf = (vn2(vP.xy * 1.6 + vI.w * 30.0) - 0.5) * 0.6 * (1.0 - smoothstep(0.15, 0.45, px)) + (vn2(vP.xy * 3.7 + 5.0) - 0.5) * 0.4 * (1.0 - smoothstep(0.07, 0.20, px));   // (finer than a pixel its holes are their mean: they would crawl as the view turns)
          if (own > 0.0 && own >= by) hid = smoothstep(0.10, 0.34, own + leaf * mix(0.9, 1.5, bare)) * mix(0.90, 0.42, bare);
          if (own < 0.10 && by < 0.10) hid = max(hid, lineAt(vG.y, 0.07 * r, px) * step(0.0, vG.x) * step(vG.x, 0.5 * end) * 0.9);
          touch = 0.62 * (1.0 - smoothstep(0.05 * r, 0.32 * r + 0.12, length(vG)));
        }
        if (max(hid, touch) < 0.004) discard;
        gl_FragColor = vec4(mix(shadeOf(vP, hid, touch), vec3(1.0), airK(vT, 0.0)), 1.0); }`,
    ...shading(THREE),
  })));
  m.frustumCulled = false; m.renderOrder = 5.4255; return m;
}
