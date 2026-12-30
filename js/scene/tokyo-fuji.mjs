import { WEST } from './data/tokyo-west.mjs?v=1';
import { once } from './tokyo-kit.mjs?v=3';

const DEG = Math.PI / 180, R = 6371, REFRACTION = 0.87;
export const FUJI = { km: 99.1, az: 247.27, high: 3776, eye: 185, reach: 15 };
export const slopeAt = x => { const a = Math.abs(x); return a < 0.36 ? FUJI.high - 45 * (0.5 + 0.5 * Math.cos(a / 0.36 * Math.PI)) * (a < 0.2 ? 1 : 0.4) : 500 + (FUJI.high - 500) * Math.exp(-(a - 0.36) / 4.6); };
const rise = (m, km) => (m - FUJI.eye) / 1000 / km - km / (2 * R) * REFRACTION;
export function silhouette() {
  const range = v => v.map((h, i) => [WEST.from + i * WEST.step, h / 1e4]), fuji = [];
  for (let i = -60; i <= 60; i++) { const x = FUJI.reach * Math.sign(i) * (Math.abs(i) / 60) ** 1.7, d = Math.atan(x / FUJI.km); fuji.push([FUJI.az + d / DEG, rise(slopeAt(x), FUJI.km / Math.cos(d))]); }
  return [range(WEST.far), fuji, range(WEST.near)];
}

export const FAR_KM = [118, FUJI.km, 62];
export const sinks = (eye, layer) => (eye - FUJI.eye) / (FAR_KM[layer] * 1000);
export function fujiMesh({ THREE, U, premul, FRAG, GLSL, VEX, white = 1 }) {
  const v = [];
  silhouette().map((top, layer) => [top, layer]).reverse().forEach(([top, layer]) => { for (let i = 1; i < top.length; i++) for (const [j, up] of [[i - 1, 0], [i, 0], [i, 1], [i - 1, 0], [i, 1], [i - 1, 1]]) v.push(top[j][0] * DEG, Math.max(0, top[j][1]) * VEX, layer * 2 + up); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const SINKS = `float sinks(float layer){ return (uCamPos.z / ${VEX.toFixed(3)} - ${FUJI.eye.toFixed(1)}) / (layer < 0.5 ? ${(FAR_KM[0] * 1000).toFixed(1)} : layer < 1.5 ? ${(FAR_KM[1] * 1000).toFixed(1)} : ${(FAR_KM[2] * 1000).toFixed(1)}); }
    `;
  const m = new THREE.Mesh(g, once(U, 'fuji', () => new THREE.ShaderMaterial({
    uniforms: { ...U, uWhite: { value: white } },
    vertexShader: GLSL + SINKS + `varying vec3 vD; varying vec2 vH; varying float vLayer;   // bearing, height, which strip and whether its top
      void main(){ vLayer = floor(position.z * 0.5 + 0.1); float up = mod(position.z, 2.0), s = mix(uDipZ - 0.0015, max(sin(position.y - ${VEX.toFixed(3)} * sinks(vLayer)), uDipZ - 0.0014), up), c = sqrt(max(1.0 - s * s, 0.0)); vH = vec2(position.x, up * position.y); vD = vec3(sin(position.x) * c, cos(position.x) * c, s);
        vec3 e = vec3(dot(vD, uCamR), dot(vD, uCamU), dot(vD, uCamF)); gl_Position = clipOf(e * (100000.0 - 15000.0 * vLayer)); }`,
    fragmentShader: FRAG + SINKS + `uniform float uWhite; varying vec3 vD; varying vec2 vH; varying float vLayer;
      void main(){
        float clear = (1.0 - uOver) * smoothstep(-0.06, -0.012, uDipZ); if (clear < 0.01) discard;   // its base is the visible horizon: over the bent ground of the other views that lies far below it, and the haze between was a pale board on the clouds
        float fuji = 1.0 - step(0.5, abs(vLayer - 1.0)), el = asin(clamp(vD.z, -1.0, 1.0)) / ${VEX.toFixed(3)} + sinks(vLayer), high = (el + ${(FUJI.km / (2 * R) * REFRACTION).toFixed(6)}) * ${(FUJI.km * 1000).toFixed(1)} + ${FUJI.eye.toFixed(1)};   // metres on the mountain
        float az = vH.x - ${(FUJI.az * DEG).toFixed(5)}, rill = vn2(vec2(az * 900.0, high / 900.0)) * 0.6 + vn2(vec2(az * 2300.0, high / 500.0)) * 0.4;
        float snow = fuji * smoothstep(0.0, 0.05, uWhite) * smoothstep(-200.0, 200.0, high - mix(3700.0, 2420.0, uWhite) - (rill - 0.5) * 1700.0);   // its edge runs down the gullies
        /* a cone: across it its wall turns from the left flank to the right one, so the Sun lies on one side of it */
        float half0 = (0.36 + 4.6 * log(${(FUJI.high - 500).toFixed(1)} / clamp(high - 500.0, 60.0, ${(FUJI.high - 500).toFixed(1)}))) / ${FUJI.km.toFixed(1)}, a = clamp(az / half0, -1.0, 1.0) * 1.4 * fuji; vec2 to = -normalize(vD.xy);
        vec3 face = normalize(vec3(to * cos(a) + vec2(-to.y, to.x) * sin(a), 0.50)); float lit = max(dot(face, uSun), 0.0) * uSunK, side = 0.88 + 0.30 * (rill - 0.5);
        vec3 rock = mix(vec3(0.23, 0.30, 0.33), vec3(0.30, 0.33, 0.40), fuji), c = lin(mix(rock, vec3(0.90, 0.92, 0.96), snow) * side * (uAmb * 0.55 + uSunCol * lit * mix(1.25, 1.6, fuji)));
        float far = vLayer < 0.5 ? 0.80 : fuji > 0.5 ? 0.62 : 0.50; far *= mix(1.0, 0.52, uTwi) * mix(0.55, 1.0, smoothstep(0.05, 0.6, uDay));   // the air between: less of it against the low light, when the shape stands out dark
        /* it only covers the sky that is there, as much as it is seen through that air (its foot in the haze hardly), and by night takes some of its light: painted with a sky of its own it stood before the city's glow as a board with a straight foot */
        float seen = (1.0 - far) * (1.0 - (1.0 - smoothstep(0.0, 0.013, el)) * 0.98), dark = (1.0 - smoothstep(0.02, 0.4, uDay)) * 0.93 * smoothstep(0.0, 0.017, el);
        /* what is left of it by night: dark blue; in the amber night the haze's own colour, darker than the sky behind it, and the farther range the more like it. Its foot shows the sky, and the haze lies in that */
        vec3 body = vec3(0.0032, 0.0040, 0.0150); if (uAmber > 0.0) body = mix(body, hazeOver(max(vD.z - uDipZ, 0.0)) * (vLayer < 0.5 ? 0.41 : fuji > 0.5 ? 0.23 : 0.14), uAmber);
        gl_FragColor = vec4(c * seen * (1.0 - dark) + body * dark, 1.0 - (1.0 - seen) * (1.0 - dark) - 0.10 * dark) * clear;
      }`,
    depthWrite: true, depthTest: true, ...premul,
  })));
  m.frustumCulled = false; m.renderOrder = 5.427; return m;
}
