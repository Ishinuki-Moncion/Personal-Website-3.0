import * as THREE from 'three';
import { phaseOf } from './tokyo-light.mjs?v=5';

export const stillURL = (name, ext) => new URL(`../../images/still/tokyo-${name}.${ext}`, import.meta.url).href;

const load = url => new Promise((resolve, reject) => { const img = new Image(); img.decoding = 'async'; img.onload = () => (img.decode ? img.decode().then(() => resolve(img), () => resolve(img)) : resolve(img)); img.onerror = () => reject(new Error('still')); img.src = url; });

export async function createTokyoStill({ U, hour, order = 5.4 }) {
  const name = phaseOf(hour); let img;
  try { img = await load(stillURL(name, 'avif')); } catch { img = await load(stillURL(name, 'jpg')); }
  const t = new THREE.Texture(img); Object.assign(t, { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  const uFade = { value: 0 };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uLens: U.uLens, uRes: U.uRes, uDpr: U.uDpr, uFade, t: { value: t } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec4 uLens; uniform float uDpr, uFade;
      void main(){ vec2 q = (gl_FragCoord.xy - uLens.xy) / uLens.z; float m = (1.0 - smoothstep(uLens.z - 0.2 * uDpr, uLens.z + 0.9 * uDpr, length(q) * uLens.z)) * uFade; if (m < 0.004) discard; gl_FragColor = vec4(texture2D(t, q * 0.5 + 0.5).rgb * m, m); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false;
  return { mesh, name, texture: t, setFade(a) { uFade.value = a; mesh.visible = a > 0.002; }, fade: () => uFade.value };
}
