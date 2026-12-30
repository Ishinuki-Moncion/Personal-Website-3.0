import { GROUND, SHORE_STEP } from './japan-ground.mjs?v=1';
import { mapSide } from './front.mjs?v=1';

export const BAY = { lat: 35.46, lon: 139.86 };
export const RING = { first: 1.6, every: 7.5, s: 2.6, from: 0.08, to: 1.03 };
export function ringAt(t) { const u = t - RING.first; if (!(u >= 0)) return -1; const v = u % RING.every; return v < RING.s ? v / RING.s : -1; }
export const REACH = { bay: 20, pad: 10, least: 44 };
export function onMark(x, y, { bay, seal, name }) {
  const x0 = Math.min(bay.x - REACH.bay, seal.x - seal.half - REACH.pad), x1 = Math.max(seal.x + seal.half, name ? name.x + name.w : -Infinity) + REACH.pad, h = REACH.least / 2;
  return x >= x0 && x <= x1 && y >= Math.min(bay.y, seal.y) - h && y <= Math.max(bay.y, seal.y) + h;
}
const COME_S = 0.18, GO_S = 0.35, TAP_PX = 10, TAP_MS = 600, WAIT_S = 6;
const THEIRS = 'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [contenteditable], nav, img, picture, video, .shot, .lightbox, .mobile-menu, .deck, .deck-toggle, .scene-levels';
const free = t => t instanceof Element && !t.closest(THEIRS) && ![...t.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());

export function createInvite(THREE, { U, GLSL, globe, put = globe.project, ground, still, seal, tokyo, bay, nameBox, go, intent, redraw }) {
  const f = v => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(6))), K = { uBayP: { value: new THREE.Vector3() }, uBayI: { value: new THREE.Vector4() }, uSealP: { value: new THREE.Vector3() }, uRing: { value: -1 } };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, ...K }, defines: ground ? { GROUND: 1 } : {},
    vertexShader: `uniform vec3 uBayP; uniform vec4 uLens; uniform vec2 uRes; uniform float uK, uDpr; void main(){ vec2 p = uLens.xy + uBayP.xy * uLens.z + mix(vec2(-34.0, -38.0), vec2(56.0, 38.0), position.xy * 0.5 + 0.5) * uK * uDpr; gl_Position = vec4(p / uRes * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: GLSL + mapSide(GLSL) + `
      uniform vec3 uBayP, uSealP; uniform vec4 uBayI, uGround; uniform float uRing, uCall, uInk, uDpr; uniform sampler2D uShoreT;
      void main(){
        float k = (1.0 - smoothstep(uLens.z - 1.5 * uDpr, uLens.z, length(gl_FragCoord.xy - uLens.xy))) * mapShare() * uInk; if (k < 0.004) discard;
        vec2 q = (gl_FragCoord.xy - uLens.xy) / uLens.z - uBayP.xy, at = vec2(dot(uBayI.xy, q), dot(uBayI.zw, q)); float d = length(at * vec2(${f(Math.cos(BAY.lat * Math.PI / 180))}, 1.0)), water = 1.0, shore = 0.0;   // degrees east and north of the bay's middle, on the ground
        #ifdef GROUND
        if (uGround.x > 0.5) {
          float sd = (textureLod(uShoreT, vec2((${f(BAY.lon - GROUND.west)} + at.x) / ${f(GROUND.east - GROUND.west)}, (${f(GROUND.north - BAY.lat)} - at.y) / ${f(GROUND.north - GROUND.south)}), 0.0).r - 0.50196) * ${f(255 / SHORE_STEP)}, w = uGround.y / ${f(GROUND.east - GROUND.west)} / (uBayP.z * uLens.z);
          water = 1.0 - smoothstep(-0.7 * w, 0.7 * w, sd); shore = exp(-sd * sd / (0.81 * w * w));
        }
        #endif
        float l = uCall * (water * exp(-d * d / 0.1156) * 0.85 + shore * exp(-d * d / 0.1764) * 0.65 + exp(-d * d / 0.3025) * 0.10);
        if (uRing >= 0.0) { float e = (d - mix(${f(RING.from)}, ${f(RING.to)}, uRing)) * uBayP.z * uLens.z / (1.1 * uDpr); l += exp(-e * e) * pow(1.0 - uRing, 1.3) * smoothstep(0.0, 0.12, uRing) * (0.35 + 0.65 * water) * 0.9 * (1.0 - uCall); }
        vec2 s = abs(gl_FragCoord.xy - uLens.xy - uSealP.xy * uLens.z); float h = uSealP.z * uLens.z * mix(1.0, 1.42, uCall), box = max(s.x, s.y), arm = min(s.x, s.y);
        l = max(l, (1.0 - smoothstep(0.4 * uDpr, 0.4 * uDpr + 1.0, abs(box - h))) * smoothstep(h * 0.45 - 0.5, h * 0.45 + 0.5, arm) * 0.95 * uCall);
        gl_FragColor = vec4(toSRGB(vec3(0.094, 0.833, 1.0) * min(l, 1.0)) * k, 1.0);   // the page's own cyan, laid on as light
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6.15; mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false;
  const by = { pointer: false, button: false, tap: 0 }, v = new THREE.Vector3(), P = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }], place = { bay: { x: 0, y: 0 }, seal: { x: 0, y: 0, half: 0 }, name: null };
  let rest = 0, hot = false, live = false;
  const at = (o, out) => put(v.fromArray(o).applyMatrix4(globe.earth.matrixWorld), out), lit = () => by.pointer || by.button || by.tap > 0;
  const heat = on => { if (on === hot) return; hot = on; const c = document.querySelector('.cursor'); if (c) c.classList.toggle('is-hot', on); else document.body.style.cursor = on ? 'pointer' : ''; };
  const point = on => { if (on === by.pointer) return; by.pointer = on; heat(on); if (on) intent(); redraw(); };
  const there = e => live && free(e.target) && onMark(e.clientX, e.clientY, place), downs = new Map();
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') point(!(e.buttons & 1) ? there(e) : by.pointer && there(e)); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => point(false), { passive: true });
  addEventListener('pointerdown', e => { downs.delete(e.pointerId); if (e.isPrimary && e.button === 0 && there(e)) downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); }, { passive: true });
  addEventListener('pointercancel', e => downs.delete(e.pointerId), { passive: true });
  addEventListener('pointerup', e => {
    const d = downs.get(e.pointerId); downs.delete(e.pointerId);
    if (!d || !there(e) || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_PX || e.timeStamp - d.t > TAP_MS) return;
    by.tap = WAIT_S; intent(); go(); redraw();
  }, { passive: true });
  return {
    mesh,
    ask(on) { if (by.button !== on) { by.button = on; redraw(); } },
    update(dt, shown) {
      live = shown; mesh.visible = U.uFade.value > 0.004 && U.uInk.value > 0.004; if (!shown && by.pointer) { by.pointer = false; heat(false); }
      by.tap = Math.max(0, by.tap - dt); const c = U.uCall, to = lit() ? 1 : 0; c.value = still || !dt ? to : c.value + Math.max(-dt / GO_S, Math.min(dt / COME_S, to - c.value));
      if (!mesh.visible) { rest = 0; return; }
      rest = shown ? rest + dt : 0; K.uRing.value = still || !dt ? -1 : ringAt(rest);
      const [o, e, n, t] = P, L = globe.layout, k = U.uK.value; at(bay.o, o); at(bay.e, e); at(bay.n, n); at(tokyo, t);
      const s = bay.step * L.r, a = (e.x - o.x) / s, b = (n.x - o.x) / s, cc = -(e.y - o.y) / s, d = -(n.y - o.y) / s, det = a * d - b * cc || 1;
      K.uBayI.value.set(d / det, -b / det, -cc / det, a / det); K.uBayP.value.set((o.x - L.cx) / L.r, -(o.y - L.cy) / L.r, Math.hypot(a, cc) / Math.cos(BAY.lat * Math.PI / 180));
      K.uSealP.value.set((t.x + seal.x * k - L.cx) / L.r, -(t.y + seal.y * k - L.cy) / L.r, seal.half * k / L.r);
      place.bay.x = o.x; place.bay.y = o.y; place.seal.x = t.x + seal.x * k; place.seal.y = t.y + seal.y * k; place.seal.half = seal.half * k; place.name = nameBox();
    },
    read: () => ({ live, lit: +U.uCall.value.toFixed(3), ring: +K.uRing.value.toFixed(3), bay: [+place.bay.x.toFixed(1), +place.bay.y.toFixed(1)], seal: [+place.seal.x.toFixed(1), +place.seal.y.toFixed(1)] }),
  };
}
