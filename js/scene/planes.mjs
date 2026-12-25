/* PLANES in and out of Tokyo (December 2026; the owner: "Build all of it"): small and slow, each a short trail on its great circle. They
   give the still room some life of its own. INVENTED TRAFFIC between real cities, not live flights: about 700 times as fast as life.
   One draw call of thin ribbons, worked out in the vertex shader from the globe's own clock. next.mjs loads it after the first frame on every
   tier; the still scene has none, and paused they stand where they are. They belong to the Earth's level: gone as the view goes down.
   They hang from the globe's earth, so they turn with it, and the ball hides the far ones. */
import * as THREE from 'three';
import { GLSL_GLOBE } from './globe.mjs?v=10';
import { latLonToXYZ } from './data/places.mjs?v=2';

const FIELD = [35.6, 139.9];          // between Haneda and Narita
/* where they go (general knowledge, to a tenth of a degree): latitude, longitude, planes on the way */
export const ROUTES = [
  [43.0, 141.4, 2], [33.6, 130.4, 2], [26.2, 127.7, 1],                                                         // Sapporo, Fukuoka, Naha
  [37.5, 126.8, 1], [39.9, 116.4, 1], [31.1, 121.3, 1], [25.1, 121.2, 1], [22.3, 113.9, 1], [14.5, 121.0, 1],   // Seoul, Beijing, Shanghai, Taipei, Hong Kong, Manila
  [13.7, 100.7, 1], [1.4, 104.0, 1], [-6.1, 106.7, 1], [28.6, 77.1, 1], [25.3, 55.4, 1], [-33.9, 151.2, 1],     // Bangkok, Singapore, Jakarta, Delhi, Dubai, Sydney
  [21.3, -157.9, 1], [34.0, -118.4, 1], [37.6, -122.4, 1], [49.2, -123.2, 1], [40.6, -73.8, 1],                 // Honolulu, Los Angeles, San Francisco, Vancouver, New York
  [51.5, -0.5, 1], [49.0, 2.5, 1], [60.3, 25.0, 1],                                                             // London, Paris, Helsinki
];
const SPEED = 0.030, TAIL = 0.13;     // radians of the Earth: a second's way, and a trail's length
const SEG = 14, COME_S = 2;           // pieces of a trail; seconds over which they come up once they have loaded

export function createPlanes({ globe }) {
  const G = globe.U, T = latLonToXYZ(...FIELD), a = [], b = [], p = [];
  let id = 0;
  for (const [lat, lon, n] of ROUTES) for (let i = 0; i < n; i++, id++) {
    const c = latLonToXYZ(lat, lon), out = (id + i) % 2 === 0, w = Math.acos(Math.min(1, c[0] * T[0] + c[1] * T[1] + c[2] * T[2]));
    a.push(...(out ? T : c), w); b.push(...(out ? c : T), out ? 1 : 0); p.push((id * 0.61803 + i * 0.27) % 1);   // each at a point of its own way
  }
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) { pos.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i < SEG) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(p), 1));
  g.instanceCount = id;
  const uK = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms: { uLens: G.uLens, uFade: G.uFade, uExposure: G.uExposure, uReveal: G.uReveal, uTime: G.uTime, uRes: G.uRes, uDpr: G.uDpr, uZoom: G.uZoom, uK },
    vertexShader: /* glsl */`
      attribute vec4 aA, aB; attribute float aP;   // from (xyz) and the way's length; to (xyz) and 1 outbound, 0 inbound; where on its way it starts
      uniform float uTime, uDpr, uReveal, uZoom, uK; uniform vec2 uRes;
      varying vec2 vS; varying float vK, vOut;
      vec3 at(float t){ float w = aA.w; return (aA.xyz * sin((1.0 - t) * w) + aB.xyz * sin(t * w)) / sin(w) * (1.004 + 0.045 * min(w, 1.2) * sin(3.14159265 * t)); }
      void main(){
        float w = aA.w, life = (w + ${TAIL}) / ${SPEED.toFixed(3)}, head = fract(uTime / life + aP) * (w + ${TAIL}) / w;   // the trail leaves the field after its plane has landed
        float t = clamp(mix(head - ${TAIL} / w, head, position.x), 0.0, 1.0);
        vec4 c = projectionMatrix * modelViewMatrix * vec4(at(t), 1.0), q = projectionMatrix * modelViewMatrix * vec4(at(t + 0.01), 1.0);
        vec2 d = (q.xy / q.w - c.xy / c.w) * uRes; d = dot(d, d) > 1e-9 ? normalize(d) : vec2(1.0, 0.0);
        c.xy += vec2(-d.y, d.x) * position.y * (0.8 + 0.9 * position.x) * uDpr / (uRes * 0.5) * c.w;
        vec3 wp = (modelMatrix * vec4(at(t), 1.0)).xyz;
        vS = position.xy; vOut = aB.w;
        vK = smoothstep(-0.02, 0.12, dot(normalize(wp), normalize(cameraPosition - wp))) * smoothstep(0.7, 1.0, uReveal) * (1.0 - smoothstep(0.1, 0.4, uZoom)) * uK
          * smoothstep(0.0, 0.05, t * w) * smoothstep(0.0, 0.05, (1.0 - t) * w);   // up from one field and down to the other
        gl_Position = c;
      }`,
    fragmentShader: GLSL_GLOBE + /* glsl */`
      varying vec2 vS; varying float vK, vOut;
      void main(){
        float across = vS.y * vS.y, trail = exp(-across * 3.2) * pow(vS.x, 2.2), head = smoothstep(0.90, 1.0, vS.x) * exp(-across * 2.4);
        vec3 c = mix(vec3(0.72, 0.90, 0.96), vec3(0.42, 0.90, 1.0), vOut) * trail * 0.42 + vec3(1.0, 0.98, 0.94) * head * 0.85;
        gl_FragColor = vec4(toSRGB(tonemap(c * vK)) * globeK(), 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7;   // with the amber line, over the coasts and the clouds
  globe.earth.add(mesh);
  return {
    mesh, count: id,
    update(dt) { if (uK.value < 1) uK.value = dt > 0 ? Math.min(1, uK.value + dt / COME_S) : 1; mesh.visible = G.uZoom.value < 0.4 && G.uReveal.value > 0.7; },
    share: () => uK.value,
  };
}
