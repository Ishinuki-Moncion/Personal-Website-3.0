/* The drawing kit for the Tokyo level's hand-made models (tokyo-landmarks.mjs: the two towers, the Rainbow Bridge), and the
 * trees near the eye. Two kinds of thing, both in the level's frame (x east, y north, metres; z TRUE metres, times VEX here):
 * - SOLIDS: flat-shaded triangles that write depth (decks, piers, legs). Per vertex: normal, paint, its own light, how it is lit.
 * - MEMBERS: steel. One strip a member that faces the eye (instanced, 16 floats), shaded as a rod with soft edges, never
 *   thinner than about a pixel: a thinner one keeps its width and gives up its strength (the roads' own rule), so a lattice
 *   tower seventy pixels tall stands still instead of shimmering.
 * By day the level's own sun and sky light them; by night each part has its own floodlight or lamps (values over 1 bloom on
 * the film). The model's strings are appended to tokyo3d.mjs's shader heads. */

/** How a part is lit at night. flood: its light's colour as it is; window: lit storeys in it; bulbs: a lamp every `gap` metres
    along a member; beacon: a red lamp that breathes; road: asphalt under street lamps; rooms: storeys of offices, some of their rooms dark. */
export const LIGHT = { flood: 0, window: 1, bulbs: 2, beacon: 3, road: 4, rooms: 5 };
/** A paint that is not a colour: Tokyo Tower's seven bands of orange and white, counted from its foot. */
export const BANDS = [7, 0, 0];

export function makeKit() {
  const P = [], N = [], C = [], E = [], I = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const kit = {
    /** a triangle, counter-clockwise from outside; col and lit: [r, g, b]; mode: LIGHT */
    tri(a, b, c, col, lit = [0, 0, 0], mode = 0) {
      const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n) || 1;
      for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...col); E.push(...lit, mode); }
    },
    quad(a, b, c, d, col, lit, mode) { kit.tri(a, b, c, col, lit, mode); kit.tri(a, c, d, col, lit, mode); },
    /** a wall whose light changes from its foot (a, b) to its top (c, d) */
    wash(a, b, c, d, col, lo, hi) { const k = E.length; kit.quad(a, b, c, d, col, lo, 0); [lo, lo, hi, lo, hi, hi].forEach((l, i) => { for (let j = 0; j < 3; j++) E[k + i * 4 + j] = l[j]; }); },
    /** between two outlines of n points ([x, y] arrays) at heights z0 and z1: the walls, and the caps asked for */
    loft(r0, z0, r1, z1, col, lit, mode, { top = true, bottom = false, topCol = col, topLit = [0, 0, 0] } = {}) {
      const n = r0.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; kit.quad([...r0[i], z0], [...r0[j], z0], [...r1[j], z1], [...r1[i], z1], col, lit, mode); }
      if (top) for (let i = 1; i < n - 1; i++) kit.tri([...r1[0], z1], [...r1[i], z1], [...r1[i + 1], z1], topCol, topLit, 0);
      if (bottom) for (let i = 1; i < n - 1; i++) kit.tri([...r0[0], z0], [...r0[i + 1], z0], [...r0[i], z0], col, lit, 0);
    },
    /** a steel member from a to b, w metres wide */
    beam(a, b, w, col, lit = [0, 0, 0], mode = 0, gap = 0) { I.push(a[0], a[1], a[2], w, b[0], b[1], b[2], mode, col[0], col[1], col[2], gap, lit[0], lit[1], lit[2], (I.length * 0.61803) % 1); },
    out: () => ({ P, N, C, E, I }),
    counts: () => ({ triangles: P.length / 9, members: I.length / 16, bytes: (P.length / 3) * 52 + I.length * 4 }),
  };
  return kit;
}
/** An outline: n points on a circle; a rectangle turned by a (radians); a square with its corners cut by c. */
export const ring = (x, y, r, n, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 2 * Math.PI; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const turned = (x, y, a) => ([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
export const rect = (x, y, hx, hy, a = 0) => [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(turned(x, y, a));
export const chamfer = (x, y, h, c, a = 0) => [[-h + c, -h], [h - c, -h], [h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c]].map(turned(x, y, a));

/** The two meshes. FRAG, GLSL: the level's fragment and vertex heads. */
export function kitMeshes(kit, { THREE, U, premul, FRAG, GLSL, VEX }) {
  const { P, N, C, E, I } = kit.out(), out = [];
  for (let i = 2; i < P.length; i += 3) P[i] *= VEX;
  for (let i = 0; i < I.length; i += 16) { I[i + 2] *= VEX; I[i + 6] *= VEX; }
  const LIT = /* glsl */`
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
  if (P.length) {
    const g = new THREE.BufferGeometry();
    for (const [k, v, n] of [['position', P, 3], ['aN', N, 3], ['aC', C, 3], ['aE', E, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: GLSL + /* glsl */`attribute vec3 aN, aC; attribute vec4 aE; varying vec3 vP, vN, vC; varying vec4 vE; varying float vT;
        void main(){ vec3 c = camOf(position); vP = position; vN = aN; vC = aC; vE = aE; vT = length(c); gl_Position = clipOfDev(devOf(c), c.z); }`,
      fragmentShader: FRAG + LIT + /* glsl */`varying vec3 vP, vN, vC; varying vec4 vE; varying float vT;
        void main(){
          if (limbCut(vP) < 0.5) discard;
          vec3 n = normalize(vN), paint = paintOf(vC, vP.z); float nt = nightOf(), shine = nt * uWin.w;
          vec3 c = dayLit(paint, vP, n), e = vE.rgb;
          if ((vE.a > 0.5 && vE.a < 1.5) || vE.a > 4.5) {   // windows: storeys of about 4 m, bays of 3 m along the wall
            vec2 t = normalize(vec2(-n.y, n.x) + 1e-5), cell = vec2(dot(vP.xy, t) / 3.0, vP.z / ${(4.2 * VEX).toFixed(2)}), f = fract(cell), fw = fwidth(cell);
            float w = smoothstep(0.08 - fw.x, 0.08 + fw.x, f.x) * (1.0 - smoothstep(0.92 - fw.x, 0.92 + fw.x, f.x)) * smoothstep(0.26 - fw.y, 0.26 + fw.y, f.y) * (1.0 - smoothstep(0.92 - fw.y, 0.92 + fw.y, f.y));
            w = mix(w, 0.55, smoothstep(0.4, 1.0, max(fw.x, fw.y))) * (1.0 - abs(n.z));
            c = mix(c, lin(uAmb * vec3(0.30, 0.36, 0.42) + uSunCol * uSunK * 0.05), w * 0.8);
            e = e * w * mix(0.55, 1.2, h2(floor(cell))) + vE.rgb * 0.10;
            if (vE.a > 4.5) {   // offices: at the golden hour they are lit before the sun is down, as many of them as work at that hour (as in the picture the owner picked)
              vec2 rm = vec2(floor(cell.x * 0.5), floor(cell.y)); float gold = smoothstep(0.1, 0.8, uTwi) * (1.0 - uOver) * (1.0 - nt);
              e = vE.rgb * w * step(h2(rm + 3.7), h2(vec2(rm.y, 5.1)) < 0.3 ? 0.88 : mix(0.34, uWin.x, gold)) * mix(mix(0.30, 0.60, gold), 1.0, h2(rm + 9.2));
              shine = max(shine, 1.2 * gold); nt = max(nt, 0.62 * gold);
            }
          } else if (vE.a > 2.5) e *= breathe(vC.r);
          c = c * mix(1.0, 0.45, nt) + e * shine;
          gl_FragColor = vec4(throughAir(c, vP, vT), 1.0);
        }`,
      depthWrite: true, depthTest: true, ...premul,
    }));
    m.frustumCulled = false; m.renderOrder = 5.42; out.push(m);
  }
  if (I.length) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(I), 16);
    ['iA', 'iB', 'iC', 'iE'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, 4 * i)));
    g.instanceCount = I.length / 16;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: GLSL + /* glsl */`attribute vec4 iA, iB, iC, iE; varying vec3 vP, vS, vV; varying vec4 vC, vE, vK; varying float vT;
        void main(){
          vec3 a = camOf(iA.xyz), b = camOf(iB.xyz);
          vec3 p = mix(iA.xyz, iB.xyz, position.x), c = mix(a, b, position.x);
          if (min(a.z, b.z) < NEAR_M || limbCut(p) < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 da = devOf(a), db = devOf(b), d = db - da; float L = length(d); d = L > 1e-3 ? d / L : vec2(1.0, 0.0);
          float lamp = iB.w > 1.5 && iB.w < 2.5 ? 1.0 : 0.0;
          float w = iA.w * lensScale(c) * uLens.z, wpx = max(w, mix(1.15, max(min(2.1 * lensSwell(c) * RING_K, 0.62 * iC.a * lensScale(c) * uLens.z / uDpr), 0.9), lamp) * uDpr), hw = 0.5 * wpx + 0.75 * uDpr;   // a lamp: a point of its own, smaller where the next one stands close
          vec2 dv = mix(da, db, position.x) + vec2(-d.y, d.x) * position.y * hw + d * (position.x * 2.0 - 1.0) * min(0.5 * wpx, 0.4 * uDpr);
          vec3 eye = normalize(uCamPos - bend(p)), ax = normalize(iB.xyz - iA.xyz + vec3(0.0, 0.0, 1e-4));
          vS = normalize(cross(eye, ax) + 1e-5); vV = eye; vP = p; vT = length(c); vC = iC; vE = vec4(iE.rgb, iB.w);
          vK = vec4(position.y * hw, 0.5 * wpx, min(1.0, w / wpx), position.x * length(iB.xyz - iA.xyz) + iE.a * 40.0);
          gl_Position = clipOfDev(dv, c.z * 0.9996 - 1.0);
        }`,
      fragmentShader: FRAG + LIT + /* glsl */`varying vec3 vP, vS, vV; varying vec4 vC, vE, vK; varying float vT;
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
    }));
    m.frustumCulled = false; m.renderOrder = 5.432; out.push(m);
  }
  return out;
}

/* TREES that stand up, near the eye: the ground's woods are painted flat, which holds from two kilometres and not from six
   hundred metres. Places are taken from the park mask (jittered on a grid), none on a building or on water; each a low round
   crown. */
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
export function treeMesh(list, { THREE, U, premul, FRAG, GLSL, VEX }) {
  const b = new THREE.IcosahedronGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', b.getAttribute('position'));
  const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 5); g.setAttribute('iT', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iS', new THREE.InterleavedBufferAttribute(ib, 1, 4)); g.instanceCount = list.length / 5;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`attribute vec4 iT; attribute float iS; varying vec3 vP, vN; varying float vT, vS, vH;
      void main(){ vec3 q = normalize(position); float w = 1.0 + 0.22 * sin(q.x * 5.0 + iS * 40.0) * cos(q.y * 6.0 + iS * 17.0), hh = iT.w;
        vP = vec3(iT.xy + q.xy * iT.z * w, (hh * 0.56 + q.z * hh * 0.46 * w) * ${VEX.toFixed(3)}); vN = normalize(q * vec3(1.0, 1.0, 1.3)); vS = iS; vH = q.z;
        vec3 c = camOf(vP); vT = length(c); gl_Position = clipOfDev(devOf(c), c.z); }`,
    fragmentShader: FRAG + /* glsl */`varying vec3 vP, vN; varying float vT, vS, vH;
      void main(){
        vec3 n = normalize(vN); float leaf = vn2(vP.xy * 0.9 + vP.z * 0.7) * 0.6 + vn2(vP.xz * 1.7 + 3.0) * 0.4;
        vec3 green = mix(vec3(0.19, 0.29, 0.18), vec3(0.30, 0.38, 0.20), vS) * mix(0.62, 1.22, leaf); green = mix(green, vec3(0.42, 0.33, 0.16), step(0.90, vS) * 0.6);
        float sh = sunShadow(vP + vec3(0.0, 0.0, 6.0)) * cloudShade(vP.xy);
        vec3 l = uAmb * mix(0.34, 0.84, clamp(vH * 0.5 + 0.5, 0.0, 1.0)) + uSunCol * uSunK * (max(dot(n, uSun), 0.0) * 1.2 * sh + max(uSun.z, 0.0) * 0.10);
        vec3 c = lin(green * l * (1.0 + 0.7 * uTwi * (1.0 - uOver))) * mix(vec3(1.0), vec3(1.06, 0.96, 0.90), uTwi * uDay * (1.0 - uOver));
        c += lampOf(vP.xy) * clamp(occAt(vP.xy).x * 1.6, 0.05, 1.0) * uWin.w * (1.0 - clamp(vH, 0.0, 1.0)) * 0.10;   // the street lamps under them
        c += vec3(0.0085, 0.0118, 0.0125) * uCityGlow * (1.0 - smoothstep(0.02, 0.4, uDay)) * mix(0.25, 1.35, clamp(vH * 0.5 + 0.5, 0.0, 1.0)) * mix(0.6, 1.4, leaf);   // by night the city's glow on their crowns
        gl_FragColor = vec4(throughAir(c, vP, vT), 1.0);
      }`,
    depthWrite: true, depthTest: true, ...premul,
  }));
  m.frustumCulled = false; m.renderOrder = 5.42; return m;
}
