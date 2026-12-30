import * as THREE from 'three';
import { GLSL_GLOBE, ORBIT_R } from './globe.mjs?v=13';
import { TOKYO, latLonToXYZ } from './data/places.mjs?v=2';
import { inEarthShadow } from './sky-math.mjs?v=1';
import { AMBER, EARTH } from './look.mjs?v=4';
import { HALF, REACH, SPAN, hides, outline, satelliteGLSL, seenBy, spanAt, stand, standing } from './satellite.mjs?v=2';

export const EYE_PERIOD_S = 120;
const OMEGA = (2 * Math.PI) / EYE_PERIOD_S;
const GHOST = 0.14;

export function createEye({ globe, detail = true, words = () => [], scrolled = () => 0 }) {
  const lin = hex => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };
  const at0 = Object.assign(standing(), { right: new THREE.Vector3(), up: new THREE.Vector3(), view: new THREE.Vector3(), sun: new THREE.Vector3(), turn: new THREE.Vector2(1, 0), lamp: new THREE.Vector2() });
  let panel = 1;
  const U = {
    uEye: { value: new THREE.Vector3() }, uA: { value: 0 }, uScale: { value: 1 }, uShade: { value: 0 },
    uRight: { value: at0.right }, uUp: { value: at0.up }, uView: { value: at0.view }, uSunL: { value: at0.sun }, uTurn: { value: at0.turn }, uGlint: { value: new THREE.Vector3() }, uLamp: { value: at0.lamp }, uSheen: { value: 0 },
    uRes: globe.U.uRes, uDpr: globe.U.uDpr, uExposure: globe.U.uExposure, uLens: globe.U.uLens,
    uVP: { value: new THREE.Matrix4() },
    cHot: { value: lin(AMBER.ring) }, cSignal: { value: lin(EARTH.orbit) }, cEvent: { value: lin(AMBER.lights[0]) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `
      uniform vec3 uEye; uniform vec2 uRes; uniform float uDpr, uScale, uA; uniform mat4 uVP; varying vec2 vP;
      void main(){
        vec4 c = uVP * vec4(uEye, 1.0); vP = position.xy * ${HALF.toFixed(1)};
        c.xy += vP * uScale * uDpr / (uRes * 0.5) * c.w;
        gl_Position = uA < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
      }`,
    fragmentShader: GLSL_GLOBE + satelliteGLSL(detail ? 3 : 2),
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 11;

  const orbit = globe.orbit, camera = globe.camera, near = c => c.projectionMatrix.elements[5] / Math.max(1e-3, c.position.z - world.z);
  const local = new THREE.Vector3(), world = U.uEye.value, tan = new THREE.Vector3(1, 0, 0);
  const city = new THREE.Vector3(), tmp = new THREE.Vector3(), invOrbit = new THREE.Matrix4(), view = new THREE.Vector3();
  const tokyoObj = new THREE.Vector3(...latLonToXYZ(TOKYO.lat, TOKYO.lon));
  let angle = 0, clock = 0, alpha = 0, behind = false, drawFade = 1, shadow = false;
  function nearestTokyo() {
    orbit.updateMatrixWorld(true);
    tmp.copy(tokyoObj).applyMatrix4(globe.earth.matrixWorld);
    tmp.applyMatrix4(invOrbit.copy(orbit.matrixWorld).invert());
    return Math.atan2(tmp.z, tmp.x);
  }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wA = [0, 0, 0], sA = [0, 0, 0];
  function light() {
    const s = globe.U.uSun.value;
    wA[0] = world.x; wA[1] = world.y; wA[2] = world.z; sA[0] = s.x; sA[1] = s.y; sA[2] = s.z;
    shadow = inEarthShadow(wA, sA);
    const d = world.dot(s);
    const perp = Math.hypot(world.x - s.x * d, world.y - s.y * d, world.z - s.z * d);
    U.uShade.value = d < 0 ? 1 - smooth(0.96, 1.04, perp) : 0;
    view.copy(camera.position).sub(world).normalize();
    panel = 0.5 + 0.5 * view.dot(s);
  }
  function placeOnRing() {
    const at = angle - 2 * Math.PI * globe.ahead() / 24;
    globe.U.uEyeA.value = at;
    U.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    local.set(Math.cos(at) * ORBIT_R, 0, Math.sin(at) * ORBIT_R);
    world.copy(local).applyMatrix4(orbit.matrixWorld);
    tan.set(Math.sin(at), 0, -Math.cos(at)).transformDirection(orbit.matrixWorld);
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const dx = world.x - cx, dy = world.y - cy, dz = world.z - cz;
    const t = Math.max(0, Math.min(1, -(cx * dx + cy * dy + cz * dz) / (dx * dx + dy * dy + dz * dz)));
    const dist = Math.hypot(cx + dx * t, cy + dy * t, cz + dz * t);
    const v = Math.max(0, Math.min(1, (dist - 0.985) / (1.003 - 0.985)));
    const vis = v * v * (3 - 2 * v);
    behind = vis < 0.5;
    const grown = near(camera) / near(globe.baseCamera); U.uScale.value = spanAt(globe.layout.r) / SPAN * Math.min(grown, 4);
    light();
    city.copy(tokyoObj).applyMatrix4(globe.earth.matrixWorld); stand(world, tan, city, view, globe.U.uSun.value, at0); U.uGlint.value.set(at0.glint.x, at0.glint.y, at0.glint.k); U.uSheen.value = at0.sheen;
    const reveal = globe.reveal();
    const fade = Math.max(0, Math.min(1, (reveal - 0.35) / 0.65));
    alpha = fade * fade * (3 - 2 * fade) * (GHOST + (1 - GHOST) * vis) * drawFade * past() * (1 - smooth(1.5, 3, grown));
    U.uA.value = alpha;
  }

  let beside = null;
  function past() {
    const s = onScreen(), { cx, r } = globe.layout; if (s.x > cx - r * 0.7) { beside = null; return 1; }
    beside ??= words(); return seenBy(beside, s.x, s.y + scrolled(), U.uScale.value);
  }
  const moved = () => { beside = null; };

  function park() { angle = nearestTokyo(); placeOnRing(); }
  function update(dt, drift = true) {
    clock += dt;
    if (drift) angle -= OMEGA * dt;
    placeOnRing();
  }
  function frontAngle() {
    orbit.updateMatrixWorld(true);
    tmp.copy(camera.position).applyMatrix4(invOrbit.copy(orbit.matrixWorld).invert());
    return Math.atan2(tmp.z, tmp.x);
  }
  function setAngle(a) { angle = a; placeOnRing(); }
  function setFade(f) { drawFade = f; }
  const reach = () => ({ x: REACH.x * U.uScale.value, y: REACH.y * U.uScale.value });
  function below(x0, x1) {
    const line = globe.orbitSeen(); let y = -Infinity;
    for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i]; if (Math.max(a.x, b.x) >= x0 && Math.min(a.x, b.x) <= x1) y = Math.max(y, a.y, b.y); }
    return y + REACH.y * U.uScale.value + 5;
  }
  function above(x0, x1) {
    const line = globe.orbitSeen(); let y = Infinity;
    for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i]; if (Math.max(a.x, b.x) >= x0 && Math.min(a.x, b.x) <= x1) y = Math.min(y, a.y, b.y); }
    return y - REACH.y * U.uScale.value - 5;
  }
  function before(x0, y0, x1, y1) { if (alpha < 0.3) return null; const s = onScreen(); return hides(at0, s.x, s.y, U.uScale.value, x0, y0, x1, y1); }
  const screen = { x: 0, y: 0 };
  function onScreen() { return globe.project(world, screen); }
  const under = () => globe.geoOf(tmp.copy(world).normalize());

  return {
    show(on) { mat.visible = on; }, reach, below, above, before, moved,
    mesh, park, update, onScreen, under, frontAngle, setAngle, setFade,
    angle: () => angle, alpha: () => alpha, behind: () => behind, shadow: () => shadow,
    debug() {
      const g = under(); const s = onScreen();
      return {
        visible: alpha > 0.05, behind, alpha: +alpha.toFixed(3), lat: +g.lat.toFixed(3), lon: +g.lon.toFixed(3),
        tokyoIsNight: globe.tokyoIsNight(), angle: +(angle * 180 / Math.PI).toFixed(4), at: +((angle * 180 / Math.PI) - 15 * globe.ahead()).toFixed(3), t: +clock.toFixed(4),
        world: [world.x, world.y, world.z].map(v => +v.toFixed(5)), x: +s.x.toFixed(1), y: +s.y.toFixed(1),
        periodS: EYE_PERIOD_S, ring: { radius: ORBIT_R, rotation: [orbit.rotation.x, orbit.rotation.y, orbit.rotation.z] },
        shadow, lit: !shadow, statusLight: U.uShade.value > 0.5, shade: +U.uShade.value.toFixed(3), panel: +panel.toFixed(3), glint: +at0.glint.k.toFixed(3), sheen: +at0.sheen.toFixed(1), looks: +at0.looks.toFixed(3), turn: +(Math.atan2(at0.turn.y, at0.turn.x) * 180 / Math.PI).toFixed(1),
        sun: [globe.U.uSun.value.x, globe.U.uSun.value.y, globe.U.uSun.value.z].map(v => +v.toFixed(5)),
        spanPx: +(SPAN * U.uScale.value).toFixed(1), detail, shape: outline(at0, s.x, s.y, U.uScale.value),
      };
    },
  };
}
