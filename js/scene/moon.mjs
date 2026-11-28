/* E2, the Moon: a small disc where the Moon really stands among the scene's stars, lit as it really is lit tonight.
   Loaded after the first frame on the tiers that load the detail (next.mjs; never on lite; ?moon=0 turns it off for
   the tab). Its arithmetic (place and phase, from formulas alone) is moon-math.mjs.

   - Place: the Moon's geocentric right ascension and declination in the frame the stars are drawn in (J2000, as
     stars.mjs draws them), through the stars' own two matrices (the sidereal turn and the Earth's rest pose, then the
     sky's lens): it stands among the stars exactly as they stand. It is in the picture only when it really is in
     that part of the sky: about a tenth of the time (the scene looks at the sky behind the Earth from Japan's side,
     so the Moon must be south of the equator and on the far side from Japan). The rest of the time nothing is drawn.
   - Phase: the terminator is half an ellipse whose width is the cosine of the phase angle, and the bright limb faces
     the Sun's place on the sky, projected through the same matrices. The dark part is drawn at a twentieth (earthshine).
   - Size: its real angular width through the sky's lens would be 7 css px on a 900 px screen; it is drawn MOON_SCALE
     times that, so the phase can be read. That is the one liberty taken (the stars take the same: they are discs).
   - It obeys what the stars obey: hidden behind the opaque disc and below the floor's horizon, dimmed in the ring's
     glare, moved with the farthest stars by the camera's travel.
   One point, one draw call; update() recomputes the place once a minute (the Moon moves its own width in an hour). */
import * as THREE from 'three';
import { GLSL_SKY, SKY_FOV } from './stars.mjs?v=2';
import { latLonToVec, DEG } from './sky-math.mjs?v=1';
import { moonEquatorial, sunEquatorial, moonPhase } from './moon-math.mjs?v=1';

export const MOON_SCALE = 2.2;          // drawn this many times its real width
const HALO = 2.0;                       // the sprite reaches this many disc radii (room for the soft halo)
const lin = hex => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };
const POLE = new THREE.Vector3(...latLonToVec(90, 0));   // the celestial north pole in the stars' frame

export function createMoon({ stars, sizeK = 1 }) {
  const S = stars.U;
  const U = {
    uR: S.uR, uP: S.uP, uRes: S.uRes, uDpr: S.uDpr, uDisc: S.uDisc, uHorizon: S.uHorizon, uReveal: S.uReveal, uMove: S.uMove, uVP: S.uVP,
    uMoonDir: { value: new THREE.Vector3(1, 0, 0) }, uSunDir: { value: new THREE.Vector3(0, 0, 1) },
    uCosI: { value: 1 }, uSizePx: { value: 15 },
    cLit: { value: lin('#eef2f5') },    // --text-1, the stars' white
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL_SKY + /* glsl */`
      uniform vec3 uMoonDir, uSunDir; uniform float uDpr, uSizePx;
      varying float vA; varying vec2 vSun;
      vec2 ndcOf(vec3 d){ vec4 c = uP * vec4(uR * d, 0.0); return c.xy / c.w; }
      void main(){
        vec4 c = uP * vec4(uR * uMoonDir, 0.0);             // a direction: at infinity, rotation only (as the stars)
        vec2 ndc = c.xy / c.w;
        // the bright limb faces the Sun: a short step along the great circle toward it, seen through the same lens
        vec3 t = normalize(uSunDir - dot(uSunDir, uMoonDir) * uMoonDir);
        vec2 toSun = (ndcOf(normalize(uMoonDir + t * 0.01)) - ndc) * uRes;
        vSun = normalize(toSun);
        ndc = uVP + (ndc - uVP) * (1.0 + uMove * nearOf(0.0));   // the camera's travel moves it as the faintest stars
        vec2 px = (ndc * 0.5 + 0.5) * uRes;
        vec2 dm = discMask(px);
        vA = (1.0 - dm.x) * mix(0.4, 1.0, dm.y) * aboveFloor(px) * (0.35 + 0.65 * uReveal);
        gl_PointSize = (c.w > 0.0 && vA > 0.004) ? uSizePx * uDpr * ${HALO.toFixed(1)} : 0.0;
        gl_Position = c.w > 0.0 ? vec4(ndc, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uCosI; uniform vec3 cLit;
      varying float vA; varying vec2 vSun;
      void main(){
        vec2 q = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y) * ${(2 * HALO).toFixed(1)};   // the disc's radius is 1; y up
        float r = length(q), aa = fwidth(r);
        float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
        float x = dot(q, vSun), y = dot(q, vec2(-vSun.y, vSun.x));
        // lit where x >= -cos(i) * sqrt(1 - y^2) (moon-math.mjs discLit), softened over a pixel
        float lit = smoothstep(-aa, aa, x + uCosI * sqrt(max(0.0, 1.0 - y * y)));
        float mu = sqrt(max(0.0, 1.0 - r * r));             // the limb is a little darker than the middle
        float body = disc * (lit * (0.62 + 0.38 * mu) + (1.0 - lit) * 0.05);
        float halo = 0.10 * (0.5 + 0.5 * uCosI) * exp(-max(r - 1.0, 0.0) * 3.5) * (1.0 - smoothstep(${(HALO - 0.4).toFixed(1)}, ${HALO.toFixed(1)}, r));   // a full Moon glares, a thin one does not
        float f = max(body, halo * (1.0 - disc));
        if (f < 0.004) discard;
        gl_FragColor = vec4(cLit, vA * f);
      }`,
    transparent: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1.1;   // with the stars, before the Earth

  let at = -Infinity, phase = null, eq = null, sizePx = 15;
  /** Recompute the place and the phase from the clock when a minute has gone by (or now: force). h: the viewport's
      height in css px (the lens is vertical). */
  function update(h, force = false) {
    const now = Date.now();
    if (!force && Math.abs(now - at) < 60000) return;
    at = now;
    eq = moonEquatorial(now, { j2000: true });
    const sun = sunEquatorial(now, { j2000: true });
    phase = moonPhase(now);
    U.uMoonDir.value.fromArray(latLonToVec(eq.dec, eq.ra));
    U.uSunDir.value.fromArray(latLonToVec(sun.dec, sun.ra));
    U.uCosI.value = Math.cos(phase.phaseAngle * DEG);
    sizePx = MOON_SCALE * sizeK * phase.diameter * DEG * (h / 2) / Math.tan(SKY_FOV * DEG / 2);
    U.uSizePx.value = sizePx;
  }
  return {
    mesh, update,
    /** For the tests and the note: where it is and what it shows. on: on screen, off the disc, above the floor. */
    debug() {
      if (!eq) return null;
      const d = U.uMoonDir.value, s = stars.screenOfDir(d.x, d.y, d.z, 0);
      /* on screen, counter-clockwise from the screen's +x (y up): the way to celestial north from the Moon, and the
         way to the Sun (the bright limb's middle). Their difference is the limb's position angle (north through east). */
      const way = t => {
        const k = t.dot(d), q = stars.screenOfDir(d.x + (t.x - k * d.x) * 0.01, d.y + (t.y - k * d.y) * 0.01, d.z + (t.z - k * d.z) * 0.01, 0);
        return s.front && q.front ? +(Math.atan2(s.y - q.y, q.x - s.x) * 180 / Math.PI).toFixed(1) : null;
      };
      return {
        ra: +eq.ra.toFixed(3), dec: +eq.dec.toFixed(3), lit: +phase.lit.toFixed(4), waxing: phase.waxing, phaseAngle: +phase.phaseAngle.toFixed(2),
        limb: +phase.limb.toFixed(1), sizePx: +sizePx.toFixed(2), x: s.x, y: s.y, front: s.front, on: s.open,
        screen: { north: way(POLE), sun: way(U.uSunDir.value) },
      };
    },
  };
}
