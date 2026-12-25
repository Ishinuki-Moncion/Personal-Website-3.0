/* The boats on the bay in front of the Tokyo level's opening view: water buses between Hinode, Odaiba and the Harumi canal,
 * the houseboats that lie off Odaiba with their red lanterns after dark, and a freighter for Shinagawa. Whole vessels, each on
 * a closed way over open water (metres of the level's frame; tests/unit/tokyo-boats.test.mjs holds every way off the shore by
 * the ground file and between the Rainbow Bridge's towers), posed in JavaScript once a frame. A wake lies on the water behind
 * what moves. Far off a boat is drawn a little larger than life (SIZE), so it reads as a boat. Reduced motion: they lie still. */
import { way } from './tokyo.mjs?v=3';
import { toRing } from './tokyo-lens.mjs?v=1';

const HOUSE = 0, BUS = 1, SHIP = 2;
/** By kind: its length (m), its pace (m a scene second), the least length on screen (css px at the desktop's ring), the most
    it is enlarged for that, the wake's length (boat lengths; 0 none), how far its way keeps off the shore (m). */
export const KINDS = [
  { name: 'houseboat', length: 23, pace: 3.4, px: 9, most: 1.7, wake: 0, clear: 14 },
  { name: 'water bus', length: 33, pace: 21, px: 12, most: 1.9, wake: 5, clear: 25 },
  { name: 'freighter', length: 105, pace: 9, px: 18, most: 1.4, wake: 2.2, clear: 45 },
];
/** [kind, where on its way it starts (0..1), the way]. */
export const BOATS = [
  [BUS, 0.62, [[-680, -1060], [-590, -1500], [-520, -2250], [-545, -2640], [-500, -3050], [-520, -3600], [-640, -3700], [-690, -3200], [-690, -2650], [-690, -2150], [-740, -1560]]],
  [BUS, 0.20, [[-400, -620], [-440, -1150], [-260, -1750], [150, -1880], [700, -1610], [1300, -1130], [1690, -800], [1760, -640], [1560, -660], [1150, -1010], [600, -1430], [260, -1690], [-60, -1560], [-260, -1130], [-320, -660]]],
  [BUS, 0.80, [[-150, -2350], [120, -2250], [420, -2330], [560, -2480], [360, -2520], [80, -2470], [-120, -2500]]],
  [HOUSE, 0.05, [[300, -3060], [400, -3010], [500, -3070], [440, -3160], [330, -3150]]],
  [HOUSE, 0.40, [[130, -3170], [240, -3140], [300, -3230], [200, -3310], [110, -3260]]],
  [HOUSE, 0.70, [[380, -2920], [460, -2900], [520, -2980], [440, -2990]]],
  [HOUSE, 0.15, [[60, -3340], [150, -3370], [170, -3450], [70, -3450]]],
  [HOUSE, 0.55, [[-60, -2140], [60, -2100], [110, -2190], [0, -2240]]],
  [HOUSE, 0.30, [[-330, -2330], [-220, -2290], [-190, -2390], [-300, -2430]]],
  [SHIP, 0.10, [[-600, -4860], [-760, -4350], [-760, -3400], [-660, -2700], [-560, -2150], [-330, -1780], [-60, -1880], [-60, -2150], [-300, -2380], [-440, -2660], [-560, -3200], [-560, -4000], [-460, -4700]]],
];

/* ---------------------------------------------------------------- the vessels: x forward, z up, true metres; [x, y, z, normal, part] */
const box = (x0, x1, y0, y1, z0, z1, part, t = 0) => {   // t: the top drawn in
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0 + t, y0 + t * 0.4, z1], [x1 - t * 1.6, y0 + t * 0.4, z1], [x1 - t * 1.6, y1 - t * 0.4, z1], [x0 + t, y1 - t * 0.4, z1]], out = [];
  for (const [a, b, c, d, n] of [[0, 1, 5, 4, [0, -1, 0]], [1, 2, 6, 5, [1, 0, 0]], [2, 3, 7, 6, [0, 1, 0]], [3, 0, 4, 7, [-1, 0, 0]], [4, 5, 6, 7, [0, 0, 1]]]) for (const i of [a, b, c, a, c, d]) out.push(...v[i], ...n, part);
  return out;
};
function hull(l, w, h, part) {
  const o = [], s = [[-l / 2, w * 0.42], [-l * 0.3, w / 2], [l * 0.28, w / 2], [l * 0.44, w * 0.26], [l / 2, 0]], P = [...s.map(([x, y]) => [x, -y]), ...s.slice(0, 4).reverse()], rise = x => (x > l * 0.3 ? h * 1.35 : h);
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy) || 1, n = [dy / q, -dx / q, 0]; for (const v of [[...a, 0], [...b, 0], [...b, rise(b[0])], [...a, 0], [...b, rise(b[0])], [...a, rise(a[0])]]) o.push(...v, ...n, part); }
  for (let i = 1; i < P.length - 1; i++) for (const p of [P[0], P[i], P[i + 1]]) o.push(...p, h * 0.92, 0, 0, 1, part + 0.4);
  return o;
}
function vessels() {
  const house = [...hull(23, 5.4, 1.3, 0), ...box(-9.6, 6.6, -2.3, 2.3, 1.2, 3.2, 1), ...box(-10.2, 7.2, -2.7, 2.7, 3.2, 3.5, 2)];
  for (const y of [-2.72, 2.72]) house.push(...box(-9.7, 7.0, y - 0.2, y + 0.2, 2.45, 3.1, 3));   // the lanterns under the eaves (a row: from here they are one line of red)
  const bus = [...hull(33, 8.4, 1.8, 4), ...box(-13, 9, -3.6, 3.6, 1.7, 4.0, 5), ...box(-13.6, 9.8, -4, 4, 4.0, 4.3, 6), ...box(2, 7, -2.6, 2.6, 4.3, 6.2, 5, 0.5)];
  const ship = [...hull(105, 16, 6.5, 7), ...box(-46, -31, -6.6, 6.6, 6.2, 19, 8), ...box(-44, -33, -7.8, 7.8, 19, 21.5, 9)];
  for (let i = 0; i < 5; i++) for (const y of [-5, 0, 5]) for (let k = 0; k < 1 + ((i * 7 + y + 5) % 3); k++) ship.push(...box(-26 + i * 13, -14.5 + i * 13, y - 2.4, y + 2.4, 6.2 + k * 2.7, 8.8 + k * 2.7, 10 + ((i * 3 + y + k + 5) % 4)));
  return [house, bus, ship];
}

export function createBoats({ THREE, U, premul, FRAG, GLSL, VEX, phone = false }) {
  const fleet = phone ? BOATS.filter((_, i) => i !== 5 && i !== 6) : BOATS, N = fleet.length, ways = fleet.map(([, , pts]) => way(pts, true)), shapes = vessels();
  const pose = fleet.map(() => new THREE.Vector4(0, 0, 1, 0)), size = fleet.map(() => 1);
  const uB = { ...U, uPose: { value: pose }, uSize: { value: size } }, V = VEX.toFixed(3);
  const PLACE = /* glsl */`uniform vec4 uPose[${N}]; uniform float uSize[${N}];
    vec3 afloat(vec3 q, int i){ vec4 P = uPose[i]; q *= uSize[i]; return vec3(P.xy + P.zw * q.x + vec2(-P.w, P.z) * q.y, max(q.z, 0.0) * ${V}); }`;
  const attach = (g, data, names) => { const n = names.reduce((s, [, k]) => s + k, 0), b = new THREE.InterleavedBuffer(new Float32Array(data), n); let o = 0; for (const [k, s] of names) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, s, o)); o += s; } return g; };
  const P = []; fleet.forEach(([k], i) => { for (let v = 0; v < shapes[k].length; v += 7) P.push(...shapes[k].slice(v, v + 7), i); });
  const bodies = new THREE.Mesh(attach(new THREE.BufferGeometry(), P, [['position', 3], ['aN', 3], ['aPart', 1], ['aBoat', 1]]), new THREE.ShaderMaterial({
    uniforms: uB,
    vertexShader: GLSL + PLACE + /* glsl */`attribute vec3 aN; attribute float aPart, aBoat; varying vec3 vP, vN, vQ; varying float vT, vPart;
      void main(){ int i = int(aBoat + 0.5); float tt = uStill > 0.5 ? 0.0 : uClock; vec3 q = position; q.z += q.y * 0.012 * sin(tt * 0.9 + aBoat * 2.0) + 0.10 * sin(tt * 0.7 + aBoat);
        vQ = position; vP = afloat(q, i); vec4 T = uPose[i]; vN = vec3(T.zw * aN.x + vec2(-T.w, T.z) * aN.y, aN.z); vPart = aPart; vec3 c = camOf(vP); vT = length(c); gl_Position = c.z < NEAR_M ? vec4(2.0, 2.0, 2.0, 1.0) : clipOfDev(devOf(c), c.z); }`,
    fragmentShader: FRAG + /* glsl */`varying vec3 vP, vN, vQ; varying float vT, vPart;
      void main(){ vec3 n = normalize(vN); float nt = 1.0 - smoothstep(0.35, 0.8, uDay), k = floor(vPart + 0.05);
        vec3 p = k < 0.5 ? vec3(0.24, 0.15, 0.10) : k < 1.5 ? vec3(0.44, 0.29, 0.18) : k < 2.5 ? vec3(0.20, 0.22, 0.25) : k < 3.5 ? vec3(0.85, 0.14, 0.09) : k < 4.5 ? vec3(0.88, 0.89, 0.90) : k < 5.5 ? vec3(0.80, 0.84, 0.88) : k < 6.5 ? vec3(0.18, 0.40, 0.66) : k < 7.5 ? (vQ.z < 2.2 ? vec3(0.45, 0.12, 0.10) : vec3(0.12, 0.17, 0.26)) : k < 9.5 ? vec3(0.86) : k < 10.5 ? vec3(0.62, 0.20, 0.13) : k < 11.5 ? vec3(0.14, 0.32, 0.54) : k < 12.5 ? vec3(0.78, 0.76, 0.70) : vec3(0.18, 0.44, 0.34);
        vec3 l = uAmb * mix(0.55, 0.86, clamp(n.z * 0.5 + 0.5, 0.0, 1.0)) + uSunCol * uSunK * (max(dot(n, uSun), 0.0) * 1.25 + max(uSun.z, 0.0) * 0.12), c = lin(p * l) * mix(1.0, 0.5, nt), e = vec3(0.0);
        float side = step(abs(n.z), 0.5);
        if (k > 0.5 && k < 1.5) e = vec3(1.9, 1.15, 0.50) * side * step(1.55, vQ.z) * step(vQ.z, 2.9) * 0.88; else if (k > 1.5 && k < 2.5) e = vec3(0.10, 0.03, 0.01); else if (k > 2.5 && k < 3.5) e = vec3(2.8, 0.42, 0.16);
        else if (k > 4.5 && k < 5.5) e = vec3(1.3, 1.2, 0.95) * side * 0.55; else if (k > 7.5 && k < 9.5) e = vec3(1.2, 0.95, 0.6) * step(0.72, h2(floor(vQ.xz / vec2(2.0, 2.6)))) * side;
        gl_FragColor = vec4(throughAir(c + e * nt, vP, vT), 1.0); }`,
    depthWrite: true, depthTest: true, ...premul,
  }));
  bodies.frustumCulled = false; bodies.renderOrder = 5.42;
  /* the wakes: two arms that open behind the stern and the foam between them, lying on the water, gone where it is smooth again */
  const w = [], S = 6; fleet.forEach(([k], i) => { const K = KINDS[k]; if (!K.wake) return; for (let s = 0; s < S; s++) for (const [e, t] of [[s, -1], [s + 1, -1], [s + 1, 1], [s, -1], [s + 1, 1], [s, 1]]) { const u = e / S, L = K.length; w.push(-L * 0.42 - u * L * K.wake, t * (L * 0.13 + u * L * K.wake * 0.20), 0.35, u, t, i); } });
  const wakes = new THREE.Mesh(attach(new THREE.BufferGeometry(), w, [['position', 3], ['aQ', 2], ['aBoat', 1]]), new THREE.ShaderMaterial({
    uniforms: uB, side: THREE.DoubleSide,
    vertexShader: GLSL + PLACE + /* glsl */`attribute vec2 aQ; attribute float aBoat; varying vec2 vQ; varying vec3 vP; varying float vT;
      void main(){ vQ = aQ; vP = afloat(position, int(aBoat + 0.5)); vec3 c = camOf(vP); vT = length(c); gl_Position = c.z < NEAR_M ? vec4(2.0, 2.0, 2.0, 1.0) : clipOfDev(devOf(c), c.z); }`,
    fragmentShader: FRAG + /* glsl */`varying vec2 vQ; varying vec3 vP; varying float vT;
      void main(){ float u = vQ.x, a = abs(vQ.y), f = pow(1.0 - u, 1.6) * (0.85 * exp(-pow((a - 0.80) / 0.13, 2.0)) + 0.75 * exp(-a * a * 14.0) * (1.0 - 0.7 * u)) * (0.62 + 0.5 * vn2(vP.xy / 5.0));
        float m = f * 0.62 * (uStill > 0.5 ? 0.0 : 1.0); if (m < 0.004) discard;
        vec3 c = lin(vec3(0.94, 0.96, 1.0) * (uAmb * 0.8 + uSunCol * uSunK * 0.35)); gl_FragColor = vec4(throughAir(c, vP, vT) * m, m * mix(0.45, 1.0, uDay)); }`,
    depthWrite: false, depthTest: true, ...premul,
  }));
  wakes.frustumCulled = false; wakes.renderOrder = 5.428;

  const a = [0, 0], b = [0, 0], e = [0, 0, 0];
  /** Each boat to its place for this moment of the level's clock, as large as SIZE asks from this eye. */
  function update({ cam, clock, still }) {
    const R = U.uLens.value.z / U.uDpr.value, T = still ? 0 : clock;
    for (let i = 0; i < N; i++) {
      const K = KINDS[fleet[i][0]], W = ways[i], s = fleet[i][1] * W.len + T * K.pace;
      W.at(s + K.length * 0.5, a); W.at(s - K.length * 0.5, b);
      const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      pose[i].set(x, y, dx / l, dy / l);
      toRing(cam.f, cam.k || 0, 1, 0, Math.hypot(x - cam.pos[0], y - cam.pos[1], cam.pos[2]), e);
      size[i] = Math.min(K.most, Math.max(1, (K.px * Math.min(1, Math.max(0.6, R / 279))) / (K.length * e[0] * R)));
    }
  }
  return { meshes: [bodies, wakes], update, counts: { boats: N, houseboats: fleet.filter(f => f[0] === HOUSE).length }, at: () => pose.map(p => [Math.round(p.x), Math.round(p.y)]) };
}
