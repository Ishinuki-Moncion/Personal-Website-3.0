/* THE PLAIN ROUND TOKYO, as the fall from the Japan map sees it (next.mjs diveCtl). Between the map, which is drawn for all of East Asia, and the
 * city's own ground, which ends with the wards, the view comes down over two hundred kilometres of land that neither of them holds. Until
 * December 2026 that second was one plain grey tone, its coast the map's own pen strokes swollen to bands, with the city a round patch on it.
 *
 * Here it is the land itself, in one small picture (images/plate/kanto-plain, tools/build-kanto-plain.mjs): the shore, the mountains' relief, what is
 * built on, what is field and what is wood, and the lights of the night. Four grey maps side by side, no colours: the city's own ground
 * tones for the hour and the weather (tokyo3d.mjs diveTones) are laid over them, so the plain and the wards are one ground in any light.
 * The picture is wound round the city: 70 m a texel at its middle, two kilometres at its edge, as the fall needs them; what is finer than a
 * texel is a grain that stays the same size on the screen while the ground comes nearer.
 *
 * It lies over the map and under the city, and only while the view falls or climbs. If the picture does not come, the fall is as it was. */
/** The picture's places. lat, lon: its middle, the baked ground's own (next.mjs DIVE_LL); reach: metres from there to its edge; wind: how tightly it is
    wound (metres: at this distance a texel covers four times the ground it does in the middle); edge: the share of a tile inside its margin; n: a tile's side, px. */
export const PLAIN = { lat: 35.6639657, lon: 139.7671249, reach: 380000, wind: 42000, edge: 0.96, n: 1024 };
const { reach: R, wind: G, edge: E } = PLAIN, FULL = ((R + G) / R) * E;
/** Metres east and north of the middle to a place in a tile (0..1 each, the second up), and back. */
export function tileOf(x, y) { const d = Math.hypot(x, y), t = d / (d + G) * FULL; return d < 1e-6 ? [0.5, 0.5] : [0.5 + 0.5 * t * x / d, 0.5 + 0.5 * t * y / d]; }
export function placeOf(u, v) { const a = 2 * u - 1, b = 2 * v - 1, t = Math.hypot(a, b), k = Math.min(0.999, t / FULL), d = G * k / (1 - k); return t < 1e-9 ? [0, 0] : [d * a / t, d * b / t]; }
/** Seen straight down with the limb on the ring, a ball shows the ground at u radii' distance at u / (1 + u u / 4) of the ring (next.mjs THE DIVE): the way back. */
export const ballOut = r => (r < 1e-4 ? r : 2 * (1 - Math.sqrt(Math.max(0, 1 - r * r))) / r);
/** The shore is a signed distance: 128 at the water's edge, more on land; a texel is SHORE of the 255 steps. */
export const SHORE = 16;

export const plainURL = ext => new URL(`../../images/plate/kanto-plain.${ext}`, import.meta.url).href;
async function load() {
  const bitmap = async ext => { const res = await fetch(plainURL(ext), { priority: 'low' }); if (!res.ok) throw new Error('plain'); return createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }); };
  try { return await bitmap('avif'); } catch { return bitmap('jpg'); }
}

const f = v => v.toFixed(4);
const FRAG = /* glsl */`
  uniform sampler2D tPlain; uniform vec4 uLens, uAt, uSun; uniform float uDpr, uFade; uniform vec3 uLand, uRoof, uSea, uAir, uLamp;   // uAt: the ring's middle (m from the picture's), metres a ring radius, 0; uLamp: how much the lamps give, by night, and the film's amber
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
  float vt(vec2 p){ return 0.55 * vn(p) + 0.45 * vn(mat2(0.80, -0.60, 0.60, 0.80) * p * 1.9 + 7.7); }   // two, turned against each other: no rows to be seen
  /* what is finer than the picture: cells of so many pixels whatever the height, fixed to the ground: one size gives way to the next as the view comes down */
  float grain(vec2 g, float cell){ float l = log2(cell / 30.0), c = 30.0 * exp2(floor(l)); return mix(vt(g / c), vt(g / (2.0 * c) + 5.3), fract(l)); }
  float lampsIn(vec2 g, float c, float px, float k){ vec2 i = floor(g / c), p = (fract(g / c) - 0.5 - (vec2(h2(i + 1.3), h2(i + 7.7)) - 0.5) * 0.84) * c / px; float b = h2(i + 9.9); return step(h2(i + 3.1), k) * (0.25 + 1.5 * b * b * b) * exp(-dot(p, p) * mix(1.1, 0.6, b)); }
  float lampsAt(vec2 g, float cell, float px, float k){ float l = log2(cell / 30.0), c = 30.0 * exp2(floor(l)), a = fract(l); vec2 t = mat2(0.866, -0.5, 0.5, 0.866) * g + 311.0; return mix(lampsIn(g, c, px, k), lampsIn(g + 97.0, 2.0 * c, px, k), a) + mix(lampsIn(t, c, px, k * 0.7), lampsIn(t + 53.0, 2.0 * c, px, k * 0.7), a); }
  void main(){
    vec2 q = (gl_FragCoord.xy - uLens.xy) / uLens.z; float r = length(q), m = (1.0 - smoothstep(uLens.z - 0.2 * uDpr, uLens.z + 0.9 * uDpr, r * uLens.z)) * uFade;
    if (m < 0.004) discard;
    float rr = min(r, 0.9995); vec2 g = uAt.xy + q * (rr < 0.001 ? 1.0 : 2.0 * (1.0 - sqrt(1.0 - rr * rr)) / (rr * rr)) * uAt.z;
    float d = max(length(g), 1.0), t = d / (d + ${f(G)}) * ${f(FULL)}; vec2 uv = (0.5 + 0.5 * t * g / d) * 0.5, dx = dFdx(uv), dy = dFdy(uv);
    float inP = 1.0 - smoothstep(${f(0.80 * E)}, ${f(0.95 * E)}, t); if (inP < 0.004) discard;
    float px = max(length(dFdx(g)), 0.5);   // metres a pixel
    float sd = (textureGrad(tPlain, uv + vec2(0.0, 0.5), dx, dy).r - 0.50196) * ${f(255 / SHORE)}, tone = textureGrad(tPlain, uv + 0.5, dx, dy).r * 2.0, wood = textureGrad(tPlain, uv, dx, dy).r, lit = textureGrad(tPlain, uv + vec2(0.5, 0.0), dx, dy).r;
    float water = 1.0 - smoothstep(-0.6, 0.6, sd / max(fwidth(sd), 1e-4));
    float fine = grain(g, px * 4.0 * uDpr), mid = grain(g + 777.0, px * 13.0 * uDpr), town = 1.0 - smoothstep(0.06, 0.46, wood), forest = smoothstep(0.58, 0.95, wood);
    // the ground's kinds as shares of the city's own tone: built on; field, in its patches; wood
    vec3 kind = mix(mix(vec3(0.98, 0.99, 0.62), vec3(0.72, 0.90, 0.52), smoothstep(0.35, 0.65, mid)), vec3(1.0), town); kind = mix(kind, vec3(0.34, 0.54, 0.37), forest);
    kind = mix(kind, vec3(0.62, 0.78, 0.52), town * smoothstep(0.66, 0.78, mid) * 0.55);   // the green among the houses
    vec3 land = mix(uLand, uRoof, town * 0.72) * kind * tone * (1.0 + (fine - 0.5) * mix(mix(0.22, 0.95, town), 0.34, forest) + (mid - 0.5) * 0.30);
    vec3 sea = uSea * (1.0 + 0.45 * exp(sd * 0.22) * (1.0 - uLamp.y));   // paler in the shallows
    vec3 c = mix(land, sea, water);
    // by night the plain is its lights
    float pts = lampsAt(g, px * 4.5 * uDpr, px * 0.8 * uDpr, clamp(lit * 0.9, 0.0, 0.8));
    vec3 lamp = mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.60, 0.27), uLamp.z);
    c += lamp * (1.0 - water) * uLamp.x * (lit * lit * 0.62 * mix(0.30, 1.0, smoothstep(0.36, 0.68, mid)) + pts * (0.20 + 0.80 * lit));
    // still a ball: tokyo3d.mjs diveBall and japan.mjs diveBall, the same rule
    float r2 = min(dot(q, q), 1.0), nz = sqrt(1.0 - r2), lam = clamp(dot(vec3(q, nz), uSun.xyz) / max(uSun.z, 0.3), 0.3, 1.12);
    c = c * (1.0 - 0.42 * (1.0 - nz)) * mix(1.0, lam, 0.45 * uSun.w) + uAir * (0.5 * pow(r, 30.0) + 0.14 * pow(r, 5.0));
    m *= inP; gl_FragColor = vec4((min(c, 1.0) + (h2(gl_FragCoord.xy) - 0.5) / 255.0) * m, m);
  }`;

/** { mesh, set({ x, y, s, k, tones }) }: one quad in the ring over the map. x, y: the ring's middle, metres from the picture's; s: metres a ring radius
    (at the middle's own scale); k: its share, 0 for not there; tones: tokyo3d.mjs diveTones. */
export async function createPlain({ THREE, U, order = 1.6 }) {
  const img = await load(), t = new THREE.Texture(img);
  Object.assign(t, { format: THREE.RedFormat, colorSpace: THREE.NoColorSpace, flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  const V3 = () => ({ value: new THREE.Vector3() }), V4 = () => ({ value: new THREE.Vector4() }), P = { uLens: U.uLens, uRes: U.uRes, uDpr: U.uDpr, uFade: { value: 0 }, tPlain: { value: t }, uAt: V4(), uSun: V4(), uLand: V3(), uRoof: V3(), uSea: V3(), uAir: V3(), uLamp: V3() };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: P, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }', fragmentShader: FRAG,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false;
  return {
    mesh, texture: t, size: [img.width, img.height],
    set({ x = 0, y = 0, s = 1, k = 0, tones = null } = {}) {
      P.uFade.value = tones ? k : 0; mesh.visible = P.uFade.value > 0.002; if (!mesh.visible) return;
      P.uAt.value.set(x, y, s, 0); P.uLand.value.fromArray(tones.land); P.uRoof.value.fromArray(tones.roof); P.uSea.value.fromArray(tones.sea); P.uAir.value.fromArray(tones.air); P.uSun.value.fromArray(tones.sun); P.uLamp.value.fromArray(tones.lamps);
    },
    share: () => +P.uFade.value.toFixed(3),
  };
}
