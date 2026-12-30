import * as THREE from 'three';
import { decodeStarsBright } from './data/stars-bright.mjs?v=1';
import { gmstDeg, latLonToVec, magToSize, magToAlpha, bvToColor, DEG } from './sky-math.mjs?v=1';
import { LOOK, num } from './look.mjs?v=4';

export const SKY_FOV = 62;
const FADE_S = 1.5;
export const NAMED = { sirius: 0, vega: 4, rigel: 6, betelgeuse: 9 };

function bake(t, n, group) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), aux = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = latLonToVec(t.dec[i] / DEG, t.ra[i] / DEG);
    pos.set(v, i * 3);
    col.set(bvToColor(t.bv[i]), i * 3);
    aux[i * 3] = magToSize(t.mag[i]); aux[i * 3 + 1] = magToAlpha(t.mag[i]); aux[i * 3 + 2] = group;
  }
  return { pos, col, aux };
}

export const GLSL_SKY = `
  uniform mat3 uR; uniform mat4 uP; uniform vec2 uRes; uniform vec4 uDisc; uniform float uHorizon, uReveal;
  // TRIAL (the stars answer the camera's travel): uMove = how far forward the camera has gone, as a share of a
  // star's distance from the vanishing point; uVP = the floor's vanishing point (ndc), where the camera is heading
  uniform float uMove; uniform vec2 uVP;
  // a star's nearness from its drawn size (7 px for Sirius down to 2.2 px at magnitude 5.5): the bright ones count
  // as near and move most, the faint ones a quarter as much. That difference is what reads as depth.
  float nearOf(float size){ return 0.25 + 0.75 * clamp((size - 2.2) / 4.8, 0.0, 1.0); }
  // the disc's mask and the ring's glare at a device-px point: x = behind the opaque disc, y = glare factor 0..1
  vec2 discMask(vec2 px){
    float d = length(px - uDisc.xy) / max(uDisc.z, 1.0);
    return vec2(uDisc.w * (1.0 - smoothstep(0.995, 1.01, d)), smoothstep(1.0, 1.333, d));
  }
  float aboveFloor(vec2 px){ return smoothstep(uHorizon - 2.0, uHorizon + 8.0, px.y); }
`;

export function createStars({ restCount = 0, earth, camera, uReveal, rest = { spin: 0, tilt: 0 } }) {
  const bright = decodeStarsBright(), wanted = Math.round((bright.ra.length + restCount) * LOOK.room.stars);
  const brightN = Math.min(bright.ra.length, wanted);
  let data = bake(bright, brightN, 0);
  const R = new THREE.Matrix3();
  const P = new THREE.Matrix4();
  const U = {
    uR: { value: R }, uP: { value: P }, uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 },
    uDisc: { value: new THREE.Vector4(0, 0, 1, 0) }, uHorizon: { value: 0 }, uReveal, uRestA: { value: 0 },
    uMove: { value: 0 }, uVP: { value: new THREE.Vector2(0, 0) },
    uCopy: { value: new THREE.Vector3(0, 0, 0) },
    uWater: { value: 0 },
  };
  const material = water => new THREE.ShaderMaterial({
    uniforms: U, defines: water ? { WATER: 1 } : {},
    vertexShader: GLSL_SKY + `
      attribute vec3 aCol; attribute vec3 aAux;
      uniform float uDpr, uRestA, uWater; uniform vec3 uCopy;
      varying vec3 vCol; varying float vA, vSpike, vScale;
      void main(){
        vec3 v = uR * position;
        vec4 c = uP * vec4(v, 0.0);                       // a direction: at infinity, rotation only
        vec2 ndc = c.xy / c.w;
        ndc = uVP + (ndc - uVP) * (1.0 + uMove * nearOf(aAux.x));   // TRIAL: forward spreads them, back closes them in
        vec2 px = (ndc * 0.5 + 0.5) * uRes;
        vec2 dm = discMask(px);
        float bright = clamp((aAux.x - 2.2) / 4.8, 0.0, 1.0);   // 0 at magnitude 5.5, 1 for Sirius
        float a = ${num(LOOK.room.starLight)} * aAux.y * mix(0.68, 1.0, smoothstep(0.0, 0.1, bright)) * (1.0 - dm.x) * mix(0.05 + 0.40 * bright, 1.0, dm.y) * aboveFloor(px);
        // hardly any behind the words, soft at the edges of their place; nor behind the header's line
        a *= 1.0 - 0.94 * (1.0 - smoothstep(uCopy.x, uCopy.x + 70.0 * uDpr, px.x)) * smoothstep(uCopy.z - 40.0 * uDpr, uCopy.z, px.y) * (1.0 - smoothstep(uCopy.y, uCopy.y + 40.0 * uDpr, px.y));
        a *= 1.0 - 0.9 * smoothstep(uRes.y - 74.0 * uDpr, uRes.y - 60.0 * uDpr, px.y);
        #ifdef WATER
        // its image: as far under the horizon as the star stands over it, as bright as still water gives it back at that angle; not where the ring's own
        // image stands, nor in front of the words
        float hz = uHorizon / uRes.y * 2.0 - 1.0, sinT = 1.0 / sqrt(1.0 + pow(1.0 / max((ndc.y - hz) * ${Math.tan(25 * DEG).toFixed(5)}, 1e-3), 2.0));
        ndc.y = 2.0 * hz - ndc.y; px = (ndc * 0.5 + 0.5) * uRes;
        a *= (0.02 + 0.98 * pow(1.0 - sinT, 5.0)) * 0.8 * uWater * (1.0 - discMask(px).x) * smoothstep(0.985, 1.02, length(px - uDisc.xy + vec2(0.0, 1.992 * uDisc.z)) / max(uDisc.z, 1.0)) * smoothstep(uCopy.x, uCopy.x + 160.0 * uDpr, px.x);
        #endif
        a *= (0.35 + 0.65 * uReveal) * (aAux.z > 0.5 ? uRestA : 1.0);
        vCol = aCol; vA = a;
        /* The sprite is vScale star-diameters wide: 2.4 for a plain star (core and halo), up to 6 for the few
           brightest, whose fine spikes need the room (first magnitude and brighter: about twenty in the whole sky). */
        vSpike = 0.55 * smoothstep(5.0, 6.8, aAux.x);
        vScale = 2.4 + 3.6 * vSpike;
        gl_PointSize = (c.w > 0.0 && a > 0.004) ? max(3.0, mix(1.45, 5.2, pow(bright, 0.9)) * uDpr * vScale) : 0.0;   // never under 3 device px
        gl_Position = c.w > 0.0 ? vec4(ndc, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vCol; varying float vA, vSpike, vScale;
      void main(){
        vec2 pc = gl_PointCoord - 0.5;
        vec2 q = pc * vScale;                            // in star diameters: |q| = 0.5 is the star's own edge
        float r = length(q);
        /* As a lens draws a star: a solid core the size of the star (as first built the core was a fraction of a
           pixel and the sky read as empty), a soft halo around it, and on the brightest two fine crossed spikes. */
        float core = 1.0 - smoothstep(0.30, 0.58, r);
        float halo = 0.24 * exp(-r * r * 2.4);
        vec2 aq = abs(q);
        float spikes = vSpike * 0.42 * max(exp(-aq.x * 11.0 - aq.y * 1.5), exp(-aq.y * 11.0 - aq.x * 1.5));
        float edge = 1.0 - smoothstep(0.82, 1.0, max(abs(pc.x), abs(pc.y)) * 2.0);   // no square sprite edge
        float f = min(1.0, core + halo + spikes) * edge;
        if (f < 0.004) discard;
        gl_FragColor = vec4(mix(vCol, vec3(1.0), 0.5 * core), vA * f);
      }`,
    transparent: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const geoOf = d => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(d.col, 3));
    g.setAttribute('aAux', new THREE.BufferAttribute(d.aux, 3));
    return g;
  };
  const points = (g, m) => { const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 1; return p; };
  const mesh = points(geoOf(data), material(false)), water = points(mesh.geometry, material(true)); water.visible = false;
  let count = brightN;

  const cam = new THREE.PerspectiveCamera(SKY_FOV, 1, 0.1, 10);
  const L = { w: 1, h: 1, dpr: 1 };
  function resize(w, h, dpr, cx, cy) {
    Object.assign(L, { w, h, dpr });
    cam.aspect = w / h; cam.updateProjectionMatrix();
    const sx = (cx / w) * 2 - 1, sy = 1 - (cy / h) * 2;
    cam.projectionMatrix.elements[8] = -sx; cam.projectionMatrix.elements[9] = -sy;
    P.copy(cam.projectionMatrix);
    U.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr)); U.uDpr.value = dpr;
  }
  function setDisc(cx, cy, r, h, dpr, cover) { U.uDisc.value.set(cx * dpr, (h - cy) * dpr, r * dpr, cover); }
  function setCopy(right, top, bottom, h, dpr) { U.uCopy.value.set(Math.min(right, 1e5) * dpr, (h - top) * dpr, (h - bottom) * dpr); }
  function setWater(k) { U.uWater.value = k; water.visible = k > 0.02; }
  function setHorizon(horizon, h, dpr) { U.uHorizon.value = (1 - horizon) * h * dpr; }

  const sid = new THREE.Matrix3(), e3 = new THREE.Matrix3(), v3m = new THREE.Matrix3(), m4 = new THREE.Matrix4();
  let gmst = 0, restA = 0, fadeFrames = 0, fadeT0 = 0, fadeFrom = null, restState = restCount > 0 ? 'waiting' : 'none';
  const eRest = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationX(rest.tilt).multiply(new THREE.Matrix4().makeRotationY(rest.spin)));
  function update(dt) {
    gmst = gmstDeg(Date.now());
    const c = Math.cos(gmst * DEG), s = Math.sin(gmst * DEG);
    sid.set(c, 0, -s, 0, 1, 0, s, 0, c);
    v3m.setFromMatrix4(m4.extractRotation(camera.matrixWorldInverse));
    R.multiplyMatrices(v3m, eRest).multiply(sid);
    if (restState === 'loaded' && restA < 1) { restA = Math.min(1, (performance.now() - fadeT0) / (FADE_S * 1000)); if (restA < 1) fadeFrames++; }
    U.uRestA.value = restA;
  }

  async function loadRest({ reduced = false, onLanded = () => {} } = {}) {
    if (restState !== 'waiting') return;
    restState = 'loading';
    try {
      const mod = await import('./data/stars-rest.mjs?v=1');
      const rest = mod.decodeStarsRest();
      const n = Math.min(restCount, rest.ra.length, wanted - brightN);
      const extra = bake(rest, n, 1);
      const all = {
        pos: new Float32Array((brightN + n) * 3), col: new Float32Array((brightN + n) * 3), aux: new Float32Array((brightN + n) * 3),
      };
      for (const k of ['pos', 'col', 'aux']) { all[k].set(data[k]); all[k].set(extra[k], brightN * 3); }
      const old = mesh.geometry;
      mesh.geometry = water.geometry = geoOf(all); old.dispose();
      data = all; count = brightN + n;
      restA = reduced ? 1 : 0; U.uRestA.value = restA;
      fadeFrom = restA; fadeT0 = performance.now();
      restState = 'loaded';
      onLanded();
    } catch {
      restState = 'failed';
    }
  }

  const tv = new THREE.Vector3(), t4 = new THREE.Vector4();
  function screenOf(i) {
    tv.set(data.pos[i * 3], data.pos[i * 3 + 1], data.pos[i * 3 + 2]).applyMatrix3(R);
    t4.set(tv.x, tv.y, tv.z, 0).applyMatrix4(P);
    if (t4.w <= 0) return { x: null, y: null, front: false };
    const near = 0.25 + 0.75 * Math.min(1, Math.max(0, (data.aux[i * 3] - 2.2) / 4.8)), k = 1 + U.uMove.value * near, vp = U.uVP.value;
    const nx = vp.x + (t4.x / t4.w - vp.x) * k, ny = vp.y + (t4.y / t4.w - vp.y) * k;
    return { x: +((nx * 0.5 + 0.5) * L.w).toFixed(2), y: +((0.5 - ny * 0.5) * L.h).toFixed(2), front: true };
  }
  function debug() {
    const named = {};
    for (const [name, i] of Object.entries(NAMED)) named[name] = { i, ra: +(bright.ra[i] / DEG).toFixed(4), dec: +(bright.dec[i] / DEG).toFixed(4), size: +data.aux[i * 3].toFixed(3), ...screenOf(i) };
    const sample = [];
    for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 40))) { const s = screenOf(i); sample.push([s.x, s.y]); }
    const dk = U.uDisc.value, dpr = L.dpr, open = [];
    for (let i = 0; i < count; i++) {
      const s = screenOf(i);
      if (!s.front || s.x < 0 || s.x > L.w || s.y < 0 || s.y > L.h) continue;
      if (dk.w > 0.5 && Math.hypot(s.x - dk.x / dpr, (L.h - s.y) - dk.y / dpr) < dk.z / dpr) continue;
      if ((L.h - s.y) * dpr < U.uHorizon.value) continue;
      open.push(i);
    }
    return {
      count, bright: brightN, rest: count - brightN, restState, restA: +restA.toFixed(3), fadeFrames, fadeFrom,
      restError: (() => { e3.setFromMatrix4(m4.extractRotation(earth.matrixWorld)); let d = 0; for (let i = 0; i < 9; i++) d = Math.max(d, Math.abs(e3.elements[i] - eRest.elements[i])); return +d.toFixed(6); })(),
      fov: SKY_FOV, gmst: +gmst.toFixed(4), move: +U.uMove.value.toFixed(5), vp: [+U.uVP.value.x.toFixed(3), +U.uVP.value.y.toFixed(3)],
      frame: R.elements.map(v => +v.toFixed(6)), named, sample,
      water: +U.uWater.value.toFixed(3), copy: U.uCopy.value.toArray().map(v => Math.round(v / L.dpr)),
      open: open.length, openBrightest: open.slice(0, 5).map(i => ({ i, ...screenOf(i), size: +data.aux[i * 3].toFixed(2) })),
    };
  }

  return {
    mesh, water, U, resize, setDisc, setHorizon, setCopy, setWater, update, loadRest, debug,
    setMove(g, vx, vy) { U.uMove.value = g; U.uVP.value.set(vx, vy); },
    get count() { return count; },
  };
}
