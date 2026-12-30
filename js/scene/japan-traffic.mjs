import { SANYO, TOHOKU } from './data/japan-map.mjs?v=1';
import { mapSide } from './front.mjs?v=1';
import { GLSL_ROUND } from './round.mjs?v=1';

const DEG = Math.PI / 180, R_KM = 6371;
export const PACE = 480;
const way = s => s.trim().split(/\s+/).map(p => p.split(',').map(Number)), of = (list, from) => list.slice(list.findIndex(p => p.name === from)).map(p => [p.lat, p.lon]);
export const RAIL = {
  tokaido: way('35.681,139.767 35.628,139.739 35.507,139.617 35.256,139.155 35.104,139.078 35.126,138.911 35.142,138.663 34.972,138.389 34.770,138.015 34.704,137.735 34.763,137.382 34.969,137.060 35.171,136.882 35.316,136.686 35.314,136.290 34.985,135.758 34.733,135.500'),
  sanyo: of(SANYO, 'Shin-Osaka'),
  kyushu: way('33.590,130.421 33.320,130.501 33.030,130.560 32.790,130.689 32.517,130.635 32.210,130.420 31.814,130.312 31.584,130.542'),
  tohoku: [[35.681, 139.767], ...of(TOHOKU, 'Ueno')],
  hokkaido: way('40.827,140.694 41.145,140.516 41.260,140.340 41.480,140.230 41.678,140.434 41.905,140.649'),
  joetsu: way('35.906,139.624 36.147,139.300 36.323,139.013 36.655,138.990 36.936,138.809 37.230,138.930 37.447,138.854 37.912,139.062'),
  hokuriku: way('36.323,139.013 36.343,138.635 36.400,138.250 36.643,138.189 36.853,138.363 37.082,138.249 37.044,137.862 36.827,137.440 36.701,137.213 36.578,136.648 36.062,136.223 35.645,136.077'),
};
const join = (...parts) => parts.reduce((a, b) => a.concat(b.slice(a.length && Math.hypot(a.at(-1)[0] - b[0][0], a.at(-1)[1] - b[0][1]) < 0.02 ? 1 : 0)), []);
const omiya = RAIL.tohoku.slice(0, RAIL.tohoku.findIndex(([la]) => la > 35.9)), HANEDA = [35.549, 139.780];
export const RUNS = [
  { kind: 'train', name: 'Tokyo, Hakata', way: join(RAIL.tokaido, RAIL.sanyo), min: 295, every: 14, main: true },
  { kind: 'train', name: 'Shin-Osaka, Kagoshima', way: join(RAIL.sanyo, RAIL.kyushu), min: 235, every: 26 },
  { kind: 'train', name: 'Tokyo, Shin-Hakodate', way: join(RAIL.tohoku, RAIL.hokkaido), min: 245, every: 17, main: true },
  { kind: 'train', name: 'Tokyo, Niigata', way: join(omiya, RAIL.joetsu), min: 115, every: 21 },
  { kind: 'train', name: 'Tokyo, Tsuruga', way: join(omiya, RAIL.joetsu.slice(0, 3), RAIL.hokuriku), min: 200, every: 23 },
  { kind: 'flight', name: 'Sapporo', way: [HANEDA, [42.775, 141.692]], min: 95, every: 34, main: true },
  { kind: 'flight', name: 'Fukuoka', way: [HANEDA, [33.586, 130.451]], min: 110, every: 37, main: true },
  { kind: 'flight', name: 'Naha', way: [HANEDA, [26.196, 127.646]], min: 160, every: 47 },
  { kind: 'flight', name: 'Seoul', way: [HANEDA, [37.558, 126.791]], min: 140, every: 53 },
  { kind: 'flight', name: 'over the Pacific', way: [HANEDA, [37.6, 146.5], [42.0, 156.0]], min: 125, every: 61 },
  { kind: 'ship', name: 'Oarai, Tomakomai', way: way('36.31,140.65 37.2,141.6 39.0,142.6 40.6,142.3 41.6,141.7 42.58,141.64'), min: 1080, every: 0 },
  { kind: 'ship', name: 'Tsuruga, Tomakomai', way: way('35.72,136.05 35.85,135.80 36.4,135.6 38.2,137.4 40.2,139.2 41.32,140.24 41.50,140.60 41.66,140.84 41.68,141.2 42.1,141.6 42.55,141.7'), min: 1200, every: 0 },
  { kind: 'ship', name: 'Osaka, Shibushi', way: way('34.58,135.35 34.29,135.02 33.8,134.95 33.1,134.3 32.6,133.0 31.75,131.72 31.27,131.45 31.42,131.15'), min: 900, every: 0 },
  { kind: 'ship', name: 'Hakata, Busan', way: way('33.64,130.33 34.05,130.0 34.75,129.6 35.06,129.08'), min: 360, every: 0 },
  { kind: 'ship', name: 'Tokyo, Ogasawara', way: way('35.20,139.77 34.9,139.62 33.6,140.2 30.5,141.2 27.10,142.15'), min: 1440, every: 0 },
  { kind: 'ship', name: 'Kagoshima, Naha', way: way('31.25,130.70 30.95,130.45 30.55,130.0 30.0,129.55 28.8,129.05 28.0,128.6 27.3,128.2 26.75,127.55 26.28,127.55'), min: 1500, every: 0 },
];
export const FLEETS = [
  { at: [39.5, 135.0], wide: [0.9, 1.3], boats: 14 }, { at: [38.0, 132.9], wide: [0.6, 0.7], boats: 9 }, { at: [36.3, 132.0], wide: [0.35, 0.6], boats: 6 }, { at: [38.3, 137.3], wide: [0.5, 0.6], boats: 7 }, { at: [41.4, 138.9], wide: [0.6, 0.5], boats: 6 },
];

export function onBall(lat, lon, r = 1, out = [0, 0, 0]) { const p = (90 - lat) * DEG, q = (lon + 180) * DEG; out[0] = -Math.sin(p) * Math.cos(q) * r; out[1] = Math.cos(p) * r; out[2] = Math.sin(p) * Math.sin(q) * r; return out; }
const STEP_KM = 6;
export function pathOf(pts, step = STEP_KM) {
  const v = pts.map(([la, lo]) => onBall(la, lo)), legs = v.slice(1).map((b, i) => Math.acos(Math.min(1, v[i][0] * b[0] + v[i][1] * b[1] + v[i][2] * b[2])) * R_KM), km = legs.reduce((a, b) => a + b, 0), n = Math.max(2, Math.round(km / step) + 1), xyz = new Float32Array(n * 3);
  for (let i = 0, leg = 0, from = 0; i < n; i++) {
    const s = km * i / (n - 1); while (leg < legs.length - 1 && s > from + legs[leg]) from += legs[leg++];
    const a = v[leg], b = v[leg + 1], om = legs[leg] / R_KM, t = legs[leg] ? Math.min(1, (s - from) / legs[leg]) : 0, so = Math.sin(om) || 1, wa = om ? Math.sin((1 - t) * om) / so : 1, wb = om ? Math.sin(t * om) / so : 0;
    for (let k = 0; k < 3; k++) xyz[i * 3 + k] = a[k] * wa + b[k] * wb;
  }
  return { km, places: n, xyz };
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RUNNING = {
  train: h => sm(5.9, 6.6, h) * (1 - sm(23.2, 24, h)),
  flight: h => sm(6.2, 7.2, h) * (1 - sm(22.2, 23.4, h)),
  ship: () => 1,
};
export const squid = day => Math.max(1 - sm(38, 66, day), sm(150, 180, day));
export const CRUISE_KM = 10.7;
export const climb = (s, km) => sm(0, 190, s) * sm(0, 230, km - s);

const KIND = { train: 0, flight: 1, ship: 2, lamp: 3, rail: 4 };
export const TRAIL = { train: [2, 17], flight: [4, 42], ship: [1, 14] };
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const HEAD = 0.99, BEHIND = 0.5;

export function makeTraffic({ raise = 9, phone = false } = {}) {
  const runs = RUNS.filter(r => !phone || r.main).map((r, i) => {
    const secs = r.min * 60 / PACE, every = r.every || secs * 2.08, n = Math.ceil(secs / every);
    return { ...r, ...pathOf(r.way), secs, every, n, phase: hash(i + 3) * every, dirs: r.every ? 2 : 1 };
  });
  const boats = f => (phone ? Math.ceil(f.boats / 2) : f.boats), rails = Object.values(RAIL).map(w => pathOf(w, 30)), fixed = rails.reduce((a, r) => a + r.places - 1, 0);
  const max = fixed + runs.reduce((a, r) => a + r.n * r.dirs * TRAIL[r.kind][0], 0) + FLEETS.reduce((a, f) => a + boats(f), 0), strokes = new Float32Array(max * 8), P = [0, 0, 0];
  let count = 0;
  const end = (o, x, y, z, w) => { strokes[o] = x; strokes[o + 1] = y; strokes[o + 2] = z; strokes[o + 3] = w; };
  for (const r of rails) for (let i = 0; i + 1 < r.places; i++, count++) for (let e = 0; e < 2; e++) end(count * 8 + e * 4, ...[0, 1, 2].map(c => r.xyz[(i + e) * 3 + c] * 1.0003), (e ? KIND.rail : 0) + BEHIND);
  const place = (r, s, o, w) => {
    const f = Math.min(1, Math.max(0, s / r.km)) * (r.places - 1), i = Math.min(r.places - 2, Math.floor(f)), t = f - i, up = r.kind === 'flight' ? 1.0004 + CRUISE_KM * raise / R_KM * climb(s, r.km) : 1.0004, X = r.xyz, a = i * 3;
    end(o, (X[a] * (1 - t) + X[a + 3] * t) * up, (X[a + 1] * (1 - t) + X[a + 4] * t) * up, (X[a + 2] * (1 - t) + X[a + 5] * t) * up, w);
  };
  return {
    max, fixed, strokes, runs,
    update(t, { hour = 12, day = 200, night = 0, seed: tonight = Math.floor(day) } = {}) {
      count = fixed;
      for (const r of runs) {
        const share = RUNNING[r.kind](hour); if (share <= 0) continue;
        const [trail, gap] = TRAIL[r.kind];
        for (let d = 0; d < r.dirs; d++) for (let i = 0; i < r.n; i++) {
          const turn = r.n * r.every, u = (((t + r.phase + d * r.every * 0.47 + i * r.every) % turn) + turn) % turn;
          const back = r.dirs === 1 ? Math.floor((t + r.phase) / r.every) % 2 !== 0 : d === 1; if (u > r.secs) continue;
          if (share < 1 && hash(i * 7.3 + d * 3.1 + r.phase) > share) continue;
          const s = u / r.secs * r.km, ends = Math.min(1, u / 0.6, (r.secs - u) / 0.6), strength = j => ends * (j ? BEHIND * (1 - j / trail) ** 1.4 : HEAD);
          for (let j = 0; j < trail && s > j * gap; j++) {
            const q0 = Math.max(0, s - (j + 1) * gap), q1 = s - j * gap;
            place(r, back ? r.km - q0 : q0, count * 8, strength(j + 1)); place(r, back ? r.km - q1 : q1, count * 8 + 4, KIND[r.kind] + strength(j)); count++;
          }
        }
      }
      const out = squid(day) * night; if (out > 0.02) for (let f = 0, id = 0; f < FLEETS.length; f++) for (let b = 0; b < boats(FLEETS[f]); b++, id++) {
        const F = FLEETS[f], D = tonight, seed = D * 31 + id * 17.7, a = hash(seed) * 6.283, q = Math.sqrt(hash(seed + 1.3));
        const lat = F.at[0] + F.wide[0] * (q * Math.sin(a) + 0.5 * hash(seed + 2.9) - 0.25) + (hash(D + f) - 0.5) * 0.7, lon = F.at[1] + F.wide[1] * (q * Math.cos(a) + 0.5 * hash(seed + 4.1) - 0.25) + (hash(D * 1.7 + f) - 0.5) * 0.8;
        onBall(lat, lon, 1.0004, P); const w = Math.min(HEAD, out * (0.62 + 0.37 * hash(seed + 5.5))), o = count++ * 8; end(o, P[0], P[1], P[2], w); end(o + 4, P[0], P[1], P[2], KIND.lamp + w);
      }
      return count;
    },
  };
}

export const LOOK = {
  thick: [0.62, 0.55, 0.5, 0, 0.42], glow: [[0.95, 1.3], [0.95, 1.1], [0.8, 1.05], [0.9, 0.95], [0, 0]], trail: [0.8, 0.6], rail: [0.95, 0.5],
  colour: [[[1, 0.98, 0.94], [1, 0.86, 0.62]], [[0.90, 0.96, 1], [0.90, 0.96, 1]], [[0.86, 0.94, 0.98], [1, 0.74, 0.42]], [[0.72, 1, 0.92], [0.72, 1, 0.92]], [[0.36, 0.15, 0.09], [0.62, 0.27, 0.13]]],
};
const f3 = v => v.toFixed(3), arr = a => `float[5](${a.map(f3).join(', ')})`, arr3 = a => `vec3[5](${a.map(c => `vec3(${c.map(f3).join(', ')})`).join(', ')})`;
const COME_S = 1.4, GO_S = 0.3;
export function drawTraffic(THREE, { U, GLSL, raise, phone = false, still = false, look = null }) {
  const LK = { ...LOOK, ...look }, aura = LK.aura ?? null;
  const T = makeTraffic({ raise, phone }), g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(T.strokes, 8); ib.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
  g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uRun: { value: still ? 1 : 0 } },
    vertexShader: `
      attribute vec4 aA, aB; uniform vec2 uRes; uniform float uDpr, uK; uniform vec3 uSun;
      varying vec2 vP; varying vec4 vS; varying vec3 vW, vC;   // along and across the stroke, device px; its length, thickness, glow and kind; strength at its ends, how far it is night there; its colour
      const float THICK[5] = ${arr(LK.thick)}; const float GLOW_D[5] = ${arr(LK.glow.map(g => g[0]))}; const float GLOW_N[5] = ${arr(LK.glow.map(g => g[1]))};
      const vec3 DAY[5] = ${arr3(LK.colour.map(c => c[0]))}; const vec3 NIGHT[5] = ${arr3(LK.colour.map(c => c[1]))};
      uniform vec4 uLens;
      ${GLSL_ROUND}
      /* whether the Earth's curve hides a place from the eye */
      float seen(vec3 w){ return ringOf(w).z > 1.0 ? 0.0 : 1.0; }
      void main(){
        vec4 wa = modelMatrix * vec4(aA.xyz, 1.0), wb = modelMatrix * vec4(aB.xyz, 1.0);
        int kind = int(aB.w); float night = 1.0 - smoothstep(-0.12, 0.10, dot(normalize(wb.xyz), uSun)), s = uK * uDpr, th = THICK[kind] * s, gl = mix(GLOW_D[kind], GLOW_N[kind], night) * s, pad = max(th + 1.5, gl * 3.2);
        vec2 a = onScreen(wa.xyz), b = onScreen(wb.xyz), d = b - a; float len = length(d); d = len > 0.01 ? d / len : vec2(1.0, 0.0);
        vec2 p = mix(a - d * pad, b + d * pad, position.x) + vec2(-d.y, d.x) * position.y * pad;
        vP = vec2(dot(p - a, d), dot(p - a, vec2(-d.y, d.x))); vS = vec4(len, th, gl, float(kind)); vW = vec3(aA.w, fract(aB.w), night); vC = mix(DAY[kind], NIGHT[kind], night);
        float on = min(seen(wa.xyz), seen(wb.xyz)); gl_Position = on > 0.5 ? vec4(p / uRes * 2.0 - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: GLSL + mapSide(GLSL) + `
      uniform vec4 uGround; uniform float uInk, uDpr, uRun; varying vec2 vP; varying vec4 vS; varying vec3 vW, vC;
      void main(){
        float ring = 1.0 - smoothstep(uLens.z - 1.5 * uDpr, uLens.z, length(gl_FragCoord.xy - uLens.xy)), t = clamp(vP.x / max(vS.x, 0.01), 0.0, 1.0), night = vW.z, far = length(vP - vec2(t * vS.x, 0.0));
        float body = (1.0 - smoothstep(vS.y - 0.6, vS.y + 0.6, far)) * min(1.0, vS.y / 0.6) * mix(vW.x, vW.y, t), head = smoothstep(${BEHIND.toFixed(2)}, ${HEAD.toFixed(2)}, vW.y) * exp(-dot(vP - vec2(vS.x, 0.0), vP - vec2(vS.x, 0.0)) / (2.0 * vS.z * vS.z + 0.01));
        float k = vS.w > 3.5 ? body * mix(${f3(LK.rail[0] / BEHIND)}, ${f3(LK.rail[1] / BEHIND)}, night)${LK.dash ? ' * step(0.5, t)' : ''}${aura ? ` + step(0.0, vP.x) * step(vP.x, vS.x) * mix(${f3(aura[0])}, ${f3(aura[1])}, night) * exp(-vP.y * vP.y / (2.0 * vS.z * vS.z + 0.01))` : ''} : (vS.w > 2.5 ? head * night : max(body * mix(${f3(LK.trail[0])}, ${f3(LK.trail[1])}, night), head)) * uRun;
        k = clamp(k, 0.0, 1.0) * ring * mapShare() * uInk * uGround.x; if (k < 0.004) discard;
        gl_FragColor = vec4(toSRGB(vC) * k, k * mix(1.0, 0.55, night * step(vS.w, 3.5)));   // by night a light adds to what lies there
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6.1; mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.visible = false;
  let t = 40, last = null;
  return {
    mesh, traffic: T, count: () => g.instanceCount, clock: () => t, share: () => mesh.material.uniforms.uRun.value,
    finish() { mesh.material.uniforms.uRun.value = 1; },
    update(dt, when, here = true) { const R = mesh.material.uniforms.uRun; if (!still) R.value = Math.min(1, Math.max(0, R.value + (here ? dt / COME_S : -dt / GO_S))); if (!still) t += dt; else if (last && last.hour === when.hour && last.day === when.day && last.night === when.night) return; last = { ...when }; g.instanceCount = T.update(t, when); ib.needsUpdate = true; },
  };
}
