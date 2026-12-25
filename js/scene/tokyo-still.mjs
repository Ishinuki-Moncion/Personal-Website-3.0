/* The Tokyo level where the city itself is not drawn (the lite tier, or a device that cannot draw to a half-float picture): a
 * STILL of the level's own opening view, for the hour it is in Tokyo now, laid in the ring where the hologram stood in before.
 * Five pictures were taken from the level itself (images/still/, tools/build-tokyo-still.mjs); a visitor
 * fetches one, when TOKYO is asked for, never before. AVIF, else JPEG; a picture that does not come changes nothing: the
 * hologram goes on standing in, silently. */
import * as THREE from 'three';
import { phaseOf } from './tokyo-light.mjs?v=3';

export const stillURL = (name, ext) => new URL(`../../images/still/tokyo-${name}.${ext}`, import.meta.url).href;

const load = url => new Promise((resolve, reject) => { const img = new Image(); img.decoding = 'async'; img.onload = () => (img.decode ? img.decode().then(() => resolve(img), () => resolve(img)) : resolve(img)); img.onerror = () => reject(new Error('still')); img.src = url; });

/** { mesh, name, setFade(a), fade() }: one quad in the ring, under the rim's light. */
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
