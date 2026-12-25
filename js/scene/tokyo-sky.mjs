/* What flies over the Tokyo level: arrivals on the real south-wind approach over Shinjuku and Shibuya into Haneda, one behind
 * the other at the true distance (two minutes, 9 km), so after dark their landing lights hang in a row over the west; a
 * departure climbing out; a high jet with its trail on clear days; two helicopters, slow and low, one over the river's mouth
 * and one between Tokyo Tower and the Rainbow Bridge. (The Moon is not here: the owner took it out on 2026-11-29.)
 *
 * Aircraft are posed in JavaScript from the page's clock (eight poses a frame, no allocation) and drawn at least a dozen css px
 * across: far off that is a few times their size, near by it is true. Reduced motion: the clock stands, so each hangs where a
 * photograph would hold it, its lamps steady. */
import { ground, way, R_EARTH } from './tokyo.mjs?v=3';
import { toRing } from './tokyo-lens.mjs?v=1';

const DEG = Math.PI / 180, VEX = 1.35;
const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------------------------------------------------------------- the ways: lon, lat, metres up; rounded, walked by distance */
export const ROUTES = {
  approach: { pts: [[139.6600, 35.7900, 1500], [139.6900, 35.7300, 1150], [139.7000, 35.6900, 900], [139.7130, 35.6560, 700], [139.7300, 35.6200, 460], [139.7600, 35.5850, 200], [139.7830, 35.5560, 20]] },
  river: { loop: true, pts: [[139.7905, 35.6530, 940], [139.7815, 35.6590, 900], [139.7715, 35.6625, 800], [139.7625, 35.6640, 720], [139.7575, 35.6605, 690], [139.7640, 35.6555, 720], [139.7745, 35.6500, 830], [139.7865, 35.6480, 930]] },
  tower: { loop: true, pts: [[139.7500, 35.6565, 300], [139.7476, 35.6612, 345], [139.7418, 35.6638, 375], [139.7396, 35.6608, 370], [139.7436, 35.6566, 345], [139.7488, 35.6512, 310], [139.7575, 35.6440, 262], [139.7655, 35.6392, 238], [139.7668, 35.6420, 240], [139.7590, 35.6505, 272]] },
};

/* ---------------------------------------------------------------- the models: x forward, y to the left, z up, true metres */
const tri = (o, a, b, c, part, id) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) o.push(...p, n[0] / l, n[1] / l, n[2] / l, part, id); };
const quad = (o, a, b, c, d, part, id) => { tri(o, a, b, c, part, id); tri(o, a, c, d, part, id); };
const both = (o, a, b, c, d, part, id) => { quad(o, a, b, c, d, part, id); quad(o, d, c, b, a, part, id); };
function tube(o, S, part, id, n = 8, y0 = 0) {   // S: [x, radius y, radius z, z of the middle] from nose to tail
  const R = S.map(([x, ry, rz, z]) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * 2 * Math.PI; return [x, y0 + Math.cos(a) * ry, z + Math.sin(a) * rz]; }));
  for (let k = 1; k < S.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(o, R[k - 1][i], R[k][i], R[k][j], R[k - 1][j], part, id); }
}
function airliner(o, id) {   // 60 m across, 62 m long
  tube(o, [[31, 0.3, 0.3, -0.6], [28.5, 1.7, 1.6, -0.3], [23, 2.9, 2.9, 0], [-12, 2.9, 2.9, 0], [-24, 1.9, 1.9, 0.9], [-31, 0.4, 0.5, 1.9]], 0, id);
  for (const e of [1, -1]) {
    const w = [[9, e * 2.6, -1.2], [-3, e * 29.5, 1.6], [-6, e * 30, 1.7], [-7.5, e * 9.5, -0.6], [-7.5, e * 2.6, -1.2]]; both(o, w[0], w[1], w[2], w[3], 1, id); both(o, w[0], w[3], w[4], w[4], 1, id);
    both(o, [-24, e * 1.2, 1.6], [-29.5, e * 10, 2.3], [-32, e * 10, 2.3], [-30, e * 1.0, 1.7], 1, id);
    tube(o, [[7.5, 1.5, 1.5, -2.6], [2.0, 1.4, 1.4, -2.6]], 3, id, 6, e * 9.6);
  }
  both(o, [-21.5, 0, 2.6], [-29.5, 0, 11.2], [-32.5, 0, 11.2], [-29.8, 0, 2.2], 2, id);
}
function helicopter(o, id) {   // 13 m long, the rotor 12 m across (drawn apart, blurred)
  tube(o, [[4.6, 0.2, 0.2, 0], [4.0, 0.9, 0.9, 0.1], [2.4, 1.15, 1.35, 0.35], [-1.2, 1.15, 1.35, 0.45], [-3.0, 0.45, 0.5, 0.9], [-9.2, 0.16, 0.2, 1.1]], 4, id);
  both(o, [-8.3, 0, 1.0], [-9.5, 0, 2.9], [-10.3, 0, 2.9], [-9.4, 0, 0.9], 5, id); both(o, [-7.6, 1.3, 1.1], [-7.6, -1.3, 1.1], [-8.4, -1.3, 1.1], [-8.4, 1.3, 1.1], 5, id);
  for (const e of [1, -1]) both(o, [2.6, e * 1.15, -1.9], [-2.4, e * 1.15, -1.9], [-2.4, e * 1.0, -1.75], [2.6, e * 1.0, -1.75], 6, id);
  tube(o, [[0.5, 0.25, 0.7, 2.0], [-0.5, 0.25, 0.7, 2.0]], 6, id, 4);
}
/** Which craft is what, in the order of the uniforms. A phone keeps one arrival and one helicopter fewer. */
export const CRAFT = (phone = false) => [...Array.from({ length: phone ? 3 : 4 }, () => 'arrival'), 'departure', 'jet', ...(phone ? ['tower'] : ['river', 'tower'])];
const KMH = { arrival: 270, heli: 165 }, SPAN = { plane: 60, heli: 13 };
/** The least size on screen (css px across, at the desktop's ring) and the most a craft is enlarged for it. */
export const SIZE = { arrival: [15, 6.5], departure: [14, 4], jet: [8, 3.5], heli: [12, 5] };
/** The departure and the high jet go by bearing (degrees) and by height over the visible horizon (radians). */
export const JET = { secs: 64, every: 118, from: 368, to: 290, el: 0.135, slope: 0.055 }, DEP = { secs: 46, every: 83, from: 293, to: 362 };
const JET_AZ0 = 328;

export function createSky({ THREE, U, premul, additive, FRAG, GLSL, phone = false }) {
  const kinds = CRAFT(phone), N = kinds.length, W = Object.fromEntries(Object.entries(ROUTES).map(([k, r]) => [k, way(r.pts.map(([a, b, h]) => [...ground(a, b), h]), r.loop)])), arrivals = kinds.filter(k => k === 'arrival').length;
  const at = kinds.map(() => new THREE.Vector4(0, 0, 0, 0)), to = kinds.map(() => new THREE.Vector4(1, 0, 0, 0)), trail = new THREE.Vector4(0, 0, 0, 0);
  const uC = { ...U, uAt: { value: at }, uTo: { value: to } };
  const POSE = /* glsl */`uniform vec4 uAt[${N}], uTo[${N}];
    vec3 turn(vec3 q, vec4 T){ float cb = sqrt(max(1.0 - T.w * T.w, 0.0)), cp = sqrt(max(1.0 - T.z * T.z, 0.0)); q = vec3(q.x, q.y * cb - q.z * T.w, q.y * T.w + q.z * cb); q = vec3(q.x * cp - q.z * T.z, q.y, q.x * T.z + q.z * cp); return vec3(T.xy * q.x + vec2(-T.y, T.x) * q.y, q.z); }
    const vec4 OFF = vec4(2.0, 2.0, 2.0, 1.0);`;
  const meshes = [];
  const mesh = (g, p, order = 5.446) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial(p)); m.frustumCulled = false; m.renderOrder = order; meshes.push(m); return m; };
  const geom = (v, names) => { const n = names.reduce((s, [, k]) => s + k, 0), b = new THREE.InterleavedBuffer(new Float32Array(v), n), g = new THREE.BufferGeometry(); let o = 0; for (const [k, s] of names) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, s, o)); o += s; } return g; };
  const isH = k => k === 'river' || k === 'tower';

  /* bodies */
  { const o = []; kinds.forEach((k, i) => (isH(k) ? helicopter : airliner)(o, i));
    mesh(geom(o, [['position', 3], ['aN', 3], ['aPart', 1], ['aCraft', 1]]), { uniforms: uC, vertexShader: GLSL + POSE + /* glsl */`attribute vec3 aN; attribute float aPart, aCraft; varying vec3 vP, vN; varying float vT, vPart, vId;
      void main(){ int i = int(aCraft + 0.5); vec4 A = uAt[i], T = uTo[i]; gl_Position = OFF; if (A.w < 0.01) return; vec3 q = position; float fat = clamp(A.w * 0.55, 1.0, 1.9); if (aPart < 0.5) q.yz *= fat; else if (aPart < 1.5) q.x *= mix(1.0, 1.5, fat - 1.0); else if (aPart > 3.5) q.yz *= mix(1.0, 1.35, fat - 1.0);   // drawn large it is drawn sturdier, or a far plane is a hair
        vP = A.xyz + turn(q * A.w, T); vN = turn(aN, T); vPart = aPart; vId = aCraft; vec3 c = camOf(vP); if (c.z < NEAR_M) return; vT = length(c); gl_Position = clipOfDev(devOf(c), c.z); }`,
    fragmentShader: FRAG + /* glsl */`varying vec3 vP, vN; varying float vT, vPart, vId;
      void main(){ vec3 n = normalize(vN); float h = h2(vec2(vId, 3.7)), k = floor(vPart + 0.1);
        vec3 tail = h < 0.35 ? vec3(0.10, 0.22, 0.52) : h < 0.7 ? vec3(0.66, 0.09, 0.10) : vec3(0.16, 0.42, 0.36);
        vec3 p = k < 0.5 ? vec3(0.90, 0.91, 0.93) : k < 1.5 ? vec3(0.62, 0.65, 0.70) : k < 2.5 ? tail : k < 3.5 ? vec3(0.42, 0.44, 0.48) : k < 4.5 ? (n.z > -0.2 && abs(n.z) < 0.45 ? tail : vec3(0.92)) : k < 5.5 ? tail : vec3(0.16);
        vec3 l = uAmb * mix(0.42, 0.86, clamp(n.z * 0.5 + 0.5, 0.0, 1.0)) + uSunCol * uSunK * (max(dot(n, uSun), 0.0) * 1.25 + max(uSun.z, 0.0) * 0.10); vec3 c = lin(p * l);
        c = mix(throughAir(c, vP, vT), c * 0.86, smoothstep(3000.0, 9000.0, vT) * 0.78);   // far off the air would swallow it: it keeps some of its own tone against the sky
        gl_FragColor = vec4(c, 1.0); }`, depthWrite: true, depthTest: true, ...premul }); }
  /* the rotors: a disc of blur with two blades in it */
  { const o = []; kinds.forEach((k, i) => { if (isH(k)) for (let j = 0; j < 20; j++) { const a = (j / 20) * 2 * Math.PI, b = ((j + 1) / 20) * 2 * Math.PI; for (const [x, y] of [[0, 0], [Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)]]) o.push(x * 6.2, y * 6.2, 2.75, x, y, i); } });
    mesh(geom(o, [['position', 3], ['aQ', 2], ['aCraft', 1]]), { uniforms: uC, side: THREE.DoubleSide, vertexShader: GLSL + POSE + /* glsl */`attribute vec2 aQ; attribute float aCraft; varying vec2 vQ;
      void main(){ int i = int(aCraft + 0.5); vec4 A = uAt[i]; gl_Position = OFF; if (A.w < 0.01) return; vQ = aQ; vec3 c = camOf(A.xyz + turn(position * A.w, uTo[i])); if (c.z < NEAR_M) return; gl_Position = clipOfDev(devOf(c), c.z); }`,
    fragmentShader: FRAG + /* glsl */`varying vec2 vQ;
      void main(){ float r = length(vQ), a = atan(vQ.y, vQ.x) - (uStill > 0.5 ? 0.6 : uClock * 21.0), blade = pow(abs(cos(a)), 60.0); float k = (0.16 + 0.55 * blade) * (1.0 - smoothstep(0.94, 1.0, r)); if (k < 0.004) discard;
        gl_FragColor = vec4(lin(vec3(0.20, 0.21, 0.23) * (uAmb + uSunCol * uSunK * 0.5)) * k, k); }`, depthWrite: false, depthTest: true, ...premul }, 5.4465); }
  /* the lamps: red on the left tip, green on the right, white strobes, a red beacon, landing lights that shine forward */
  { const o = [], L = (i, p, c, mode, px) => o.push(...p, ...c, mode, px, i, (i * 0.37) % 1), RED = [2.6, 0.10, 0.05], GREEN = [0.10, 2.3, 0.55], WHITE = [3.0, 3.0, 3.1], LAND = [4.2, 3.9, 3.3];
    kinds.forEach((k, i) => {
      if (isH(k)) { L(i, [0.4, 1.3, 0], RED, 0, 1.5); L(i, [0.4, -1.3, 0], GREEN, 0, 1.5); L(i, [-0.4, 0, -1.2], RED, 2, 2.4); L(i, [-9.4, 0, 2.9], WHITE, 1, 2.4); L(i, [5, 0, -0.6], LAND, 3, 2.2); return; }
      L(i, [-5, 30, 1.8], RED, 0, 1.6); L(i, [-5, -30, 1.8], GREEN, 0, 1.6); L(i, [-6, 30, 1.8], WHITE, 1, 2.6); L(i, [-6, -30, 1.8], WHITE, 1, 2.6); L(i, [0, 0, 3.2], RED, 2, 2.0);
      if (k !== 'jet') { L(i, [32, 1.9, -1.5], LAND, 3, 2.5); L(i, [32, -1.9, -1.5], LAND, 3, 2.5); }
    });
    const m = new THREE.Points(geom(o, [['position', 3], ['aC', 3], ['aMode', 1], ['aPx', 1], ['aCraft', 1], ['aPh', 1]]), new THREE.ShaderMaterial({ uniforms: uC, vertexShader: GLSL + POSE + /* glsl */`attribute vec3 aC; attribute float aMode, aPx, aCraft, aPh; varying vec3 vC;
        void main(){ int i = int(aCraft + 0.5); vec4 A = uAt[i], T = uTo[i]; gl_PointSize = 0.0; gl_Position = OFF; if (A.w < 0.01) return; vec3 p = A.xyz + turn(position * A.w, T), c = camOf(p); if (c.z < NEAR_M) return;
          float nt = 1.0 - smoothstep(0.35, 0.85, uDay), t = uClock + aPh * 3.0, on = 1.0;
          if (aMode > 0.5 && aMode < 1.5) on = uStill > 0.5 ? 0.55 : step(0.93, fract(t * 0.85)) + step(0.93, fract(t * 0.85 + 0.14)); else if (aMode > 1.5 && aMode < 2.5) on = uStill > 0.5 ? 0.8 : smoothstep(0.55, 0.95, sin(t * 5.0)); else if (aMode > 2.5) { vec3 e = normalize(uCamPos - bend(p)); on = pow(max(dot(e, turn(vec3(1.0, 0.0, -0.05), T)), 0.0), 1.4); nt = max(nt, 0.10); }
          vC = aC * on * nt; if (on * nt < 0.01) return; gl_PointSize = uDpr * aPx * mix(0.55, 1.0, nt) * (1.0 + 0.8 * clamp(1500.0 / c.z, 0.0, 1.0)) * RING_K * 2.05 * lensSwell(c); gl_Position = clipOfDev(devOf(c), c.z - 6.0); }`,
      fragmentShader: FRAG + /* glsl */`varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, g = exp(-r * r * 9.0) + 0.10 * exp(-r * r * 2.2) * (1.0 - r), k = max(g, 0.0); if (k < 0.004) discard; gl_FragColor = vec4(vC * k, 0.0); }`, depthWrite: false, depthTest: true, ...additive }));
    m.frustumCulled = false; m.renderOrder = 5.448; meshes.push(m); }
  /* the trail: a strip on the sky from the jet back to where it came in, two lines that spread into one */
  { const v = [], S = 64; for (let i = 0; i < S; i++) for (const [e, s] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]]) v.push(e / S, s, 0); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    mesh(g, { uniforms: { ...U, uTrail: { value: trail } }, vertexShader: GLSL + /* glsl */`uniform vec4 uTrail; varying vec2 vQ; varying float vW, vL;   // uTrail: bearing of the jet, of the trail's end; height over the visible horizon at the bearing JET_AZ0 and its slope
      vec3 dirAt(float az){ float s = uDipZ + uTrail.z + uTrail.w * (az - ${(JET_AZ0 * DEG).toFixed(4)}), c = sqrt(max(1.0 - s * s, 0.0)); return vec3(sin(az) * c, cos(az) * c, s); }
      vec2 dev(vec3 d, out float z){ vec3 c = vec3(dot(d, uCamR), dot(d, uCamU), dot(d, uCamF)); z = c.z; return devOf(vec3(c.xy, max(c.z, 0.05))); }
      void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); float u = position.x, az = mix(uTrail.x, uTrail.y, u), z0, z1; vec2 a = dev(dirAt(az), z0), b = dev(dirAt(az + (uTrail.y > uTrail.x ? 0.004 : -0.004)), z1); if (z0 < 0.08 || z1 < 0.08) return; vec2 d = normalize(b - a + 1e-5), n = vec2(-d.y, d.x);
        float back = abs(az - uTrail.x); vW = uDpr * mix(0.7, 3.4, smoothstep(0.0, 0.55, back)) * RING_K; vL = back; vQ = vec2(back, position.y); gl_Position = clipOfDev(a + n * position.y * (vW + uDpr), 90000.0); }`,
    fragmentShader: FRAG + /* glsl */`varying vec2 vQ; varying float vW, vL;
      void main(){ float y = abs(vQ.y) * (vW + uDpr) / max(vW, 0.1), merge = smoothstep(0.05, 0.30, vL), two = exp(-pow((y - 0.55) / 0.30, 2.0)), one = exp(-y * y * 2.2); float puff = 0.72 + 0.28 * vn2(vec2(vL * 90.0, vQ.y * 1.3)); float k = mix(two, one * 0.72, merge) * puff * smoothstep(0.004, 0.016, vL) * (1.0 - smoothstep(0.30, 0.72, vL)) * (1.0 - uOver) * smoothstep(0.05, 0.4, uDay) * 0.78; if (k < 0.004) discard;
        vec3 c = lin(vec3(0.98) * (uAmb * 0.55 + uSunCol * uSunK * 0.72)) * mix(1.25, 1.7, uTwi); gl_FragColor = vec4(c * k, k); }`, depthWrite: false, depthTest: true, ...premul }, 5.443); }

  /* ---- the poses, once a frame */
  const o = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], e = [0, 0, 0], sky = [0, 0, 0]; let S = 0;
  /** Craft i at (x, y, z drawn metres), nose along (dx, dy, dz), banked; as large as SIZE asks. */
  function put(i, x, y, z, dx, dy, dz, bank, span, [px, most], cam) {
    const vx = x - cam.pos[0], vy = y - cam.pos[1], vz = z - cam.pos[2], dot = v => vx * v[0] + vy * v[1] + vz * v[2], w = Math.max(20, dot(cam.F));
    toRing(cam.f, cam.k || 0, 1, 0, Math.hypot(dot(cam.R), dot(cam.U), w), e);   // ring radii a metre covers there
    const R = U.uLens.value.z / U.uDpr.value, l = Math.hypot(dx, dy) || 1, L = Math.hypot(l, dz);
    at[i].set(x, y, z, clamp((px * clamp(R / 279, 0.6, 1)) / (span * e[0] * R), 1, most)); to[i].set(dx / l, dy / l, dz / L, bank);
  }
  /** By bearing (degrees) and height over the visible horizon (radians), at D metres: for what is too far for the bent plain. */
  function onSky(az, el, D, cam) {
    const s = U.uDipZ.value + el, c = Math.sqrt(1 - s * s), x = Math.sin(az * DEG) * c * D, y = Math.cos(az * DEG) * c * D, F = U.uFocus.value;
    sky[0] = cam.pos[0] + x; sky[1] = cam.pos[1] + y; sky[2] = cam.pos[2] + s * D + ((sky[0] - F.x) ** 2 + (sky[1] - F.y) ** 2) * U.uBendK.value + (x * x + y * y) / (2 * R_EARTH); return sky;
  }
  /** dt: seconds since the last frame (0: standing); clock: the level's. */
  function update({ cam, clock, still, dt }) {
    if (still) S = 61; else S += dt * 3.2;   // arrivals at about three times life: a descent, not a dash
    const T = still ? 17 : clock;
    for (let i = 0; i < N; i++) {
      const k = kinds[i];
      if (k === 'arrival') {
        const w = W.approach, gap = Math.max(9000, w.len / arrivals), s = (i * gap + S * KMH.arrival / 3.6) % (arrivals * gap);
        if (s > w.len - 900) { at[i].w = 0; continue; }
        w.at(s, o); w.at(Math.min(w.len, s + 500), a); w.at(Math.max(0, s - 500), b);
        put(i, o[0], o[1], o[2] * VEX, a[0] - b[0], a[1] - b[1], a[2] - b[2] + 60, 0, SPAN.plane, SIZE.arrival, cam);
      } else if (k === 'departure') {
        const u = ((T + 14) % DEP.every) / DEP.secs; if (u > 1) { at[i].w = 0; continue; }
        const az = mix(DEP.from, DEP.to, u), p = onSky(az, 0.012 + 0.125 * u ** 1.25, 8200, cam), h = (az + 78) * DEG;
        put(i, p[0], p[1], p[2], Math.sin(h), Math.cos(h), 0.17, -0.10, SPAN.plane, SIZE.departure, cam);
      } else if (k === 'jet') {
        const t = (T + 40) % JET.every, u = t / JET.secs, az = mix(JET.from, JET.to, Math.min(u, 1.25)), dir = Math.sign(JET.to - JET.from), len = Math.min(Math.abs(az - JET.from), 42), fade = u > 1.25 ? 1 - sm(1.25, 1.8, u) : 1;
        trail.set(az * DEG, (az - dir * len * fade) * DEG, JET.el, JET.slope); if (u > 1.25) { at[i].w = 0; continue; }
        const p = onSky(az, JET.el + JET.slope * (az - JET_AZ0) * DEG, 26000, cam), h = (az + dir * 90) * DEG;
        put(i, p[0], p[1], p[2], Math.sin(h), Math.cos(h), 0.02, 0, SPAN.plane, SIZE.jet, cam);
      } else {
        const w = W[k], s = T * (KMH.heli / 3.6) * (k === 'river' ? 1.7 : 1.15) + (k === 'river' ? 0.62 : 0.16) * w.len; w.at(s, o); w.at(s + 60, a); w.at(s - 60, b);
        const dh = Math.atan2(a[1] - o[1], a[0] - o[0]) - Math.atan2(o[1] - b[1], o[0] - b[0]);
        put(i, o[0], o[1], o[2] * VEX, a[0] - b[0], a[1] - b[1], -12, clamp(-Math.atan2(Math.sin(dh), Math.cos(dh)) * 1.1, -0.4, 0.4), SPAN.heli, SIZE.heli, cam);
      }
    }
  }
  return { meshes, update, counts: { planes: kinds.filter(k => !isH(k)).length, helicopters: kinds.filter(isH).length }, at: () => at.map((v, i) => [kinds[i], +v.w.toFixed(2)]) };
}
