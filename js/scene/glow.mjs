/* GP1, the glow pass: selective bloom for the things that are light sources (the ring's hot line, the night-side city
   lights, the aurora, Tokyo's point, the arc and its head). Loaded after the first frame on the tiers that load the
   detail (next.mjs; never on lite; ?glow=0 turns it off for the tab).

   The frame the owner approved is not touched: the scene is still drawn straight to the canvas, by the same shaders,
   blended in display space as before. The glow is one more layer laid over it:
     1. the SOURCE. The scene's glowing meshes each have a twin on GLOW_LAYER, built from the same shader source with
        `#define GLOW`: it writes that mesh's light alone, linear and unclamped (no roll-off, no sRGB), into a
        half-float target at `scale` of the canvas. The Earth's body is drawn depth-only, so the far side stays hidden.
        Nothing else is in it: thin lines (the coast, the graticule, the cloud contours, the orbit ring), the land's
        dots by day, the stars and the rain do not glow.
     2. the BLUR. A chain of half-float targets, each half the size of the one before: a 13-tap downsample on the
        way down, a 3x3 tent on the way up, each level added to the one above it (no threshold; after the method in
        LearnOpenGL's "Physically based bloom", which is Jimenez's for Call of Duty: Advanced Warfare, SIGGRAPH 2014).
        Every level carries the same light, twice as wide: together a falloff close to 1/r^2, tight at the source.
        The last step up is written over the source, so the layer reads one half-size picture.
     3. the LAYER. One full-screen triangle in the scene, drawn after the rain and BEFORE the copy's veil (so the veil
        dims the glow with everything else and the text keeps its contrast): the blurred light, rolled off by its
        brightest channel (the scene's own hue-preserving curve: a hot cyan stays cyan, a hot amber stays amber),
        encoded to sRGB, dithered with interleaved gradient noise (Jimenez 2014; +-0.5/255) and screen-blended like
        the scene's other large layers (it can lift the dark, never push a lit pixel to white).
   ?sceneDebug=1&glowTone=neutral|aces swaps the roll-off for Khronos PBR Neutral or ACES filmic, for comparing (the
   two curves are three.js's own, MIT). The comparison is in the track's note: both shift this scene's cyan or amber
   where the scene's own curve does not.

   Costs: one extra pass over the glowing meshes at a quarter of the pixels, 2 x mips small full-screen passes, and one
   full-screen triangle with one texture read in the frame. No per-frame allocation. */
import * as THREE from 'three';
import { GLOW_LOOK, GLOW_PROFILES, glowSizes } from './glow-math.mjs?v=1';

export const GLOW_LAYER = 1;
const TONES = { own: 0, neutral: 1, aces: 2 };

const TRI_VERT = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/* 13 taps (Jimenez 2014): five overlapping 2x2 boxes, each read with one bilinear sample; uTexel = 1 / source size */
const DOWN_FRAG = /* glsl */`
  uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  vec3 at(float x, float y){ return texture2D(tSrc, vUv + uTexel * vec2(x, y)).rgb; }
  void main(){
    vec3 e = at(0.0, 0.0);
    vec3 corners = at(-2.0, 2.0) + at(2.0, 2.0) + at(-2.0, -2.0) + at(2.0, -2.0);
    vec3 edges = at(0.0, 2.0) + at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0);
    vec3 inner = at(-1.0, 1.0) + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0);
    gl_FragColor = vec4(max(e * 0.125 + corners * 0.03125 + edges * 0.0625 + inner * 0.125, 0.0), 1.0);
  }`;
/* a 3x3 tent of the smaller level (uTexel = 1 / its size), times uK: added to the level above (additive blend) */
const TENT = /* glsl */`
  vec3 tent(sampler2D t, vec2 uv, vec2 px){
    vec3 s = texture2D(t, uv).rgb * 4.0;
    s += (texture2D(t, uv + vec2(px.x, 0.0)).rgb + texture2D(t, uv - vec2(px.x, 0.0)).rgb + texture2D(t, uv + vec2(0.0, px.y)).rgb + texture2D(t, uv - vec2(0.0, px.y)).rgb) * 2.0;
    s += texture2D(t, uv + px).rgb + texture2D(t, uv - px).rgb + texture2D(t, uv + vec2(px.x, -px.y)).rgb + texture2D(t, uv + vec2(-px.x, px.y)).rgb;
    return s / 16.0;
  }`;
const UP_FRAG = /* glsl */`
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
  ${TENT}
  void main(){ gl_FragColor = vec4(tent(tSrc, vUv, uTexel) * uK, 1.0); }`;
const LAYER_FRAG = /* glsl */`
  uniform sampler2D tSrc; uniform float uStrength; uniform int uTone; varying vec2 vUv;
  vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
  // the scene's own roll-off (globe.mjs tonemap, weather.mjs encode): by the brightest channel, so the hue is kept
  vec3 rollOff(vec3 c){ float m = max(max(c.r, c.g), c.b); return m > 1e-5 ? c * ((1.0 - exp(-m)) / m) : c; }
  // for comparing only (?glowTone=): three.js r187's NeutralToneMapping and ACESFilmicToneMapping (MIT), exposure 1
  vec3 neutral(vec3 color){
    const float start = 0.8 - 0.04, desat = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < start) return color;
    float d = 1.0 - start;
    float newPeak = 1.0 - d * d / (peak + d - start);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desat * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
  }
  vec3 rrtOdt(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 aces(vec3 color){
    const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    return clamp(outM * rrtOdt(inM * (color / 0.6)), 0.0, 1.0);
  }
  // interleaved gradient noise (Jimenez 2014), 0..1
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main(){
    vec3 b = max(texture2D(tSrc, vUv).rgb, 0.0) * uStrength;   // one read: the chain's last step already spread it (render)
    vec3 c = uTone == 1 ? neutral(b) : (uTone == 2 ? aces(b) : rollOff(b));
    gl_FragColor = vec4(toSRGB(c) + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }`;

/** Half-float colour targets can be drawn to here. */
export function glowSupported(renderer) {
  return renderer.capabilities.isWebGL2 !== false && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
}
/** sources: () => [{ mesh, key, blend: 'add' | 'max' }] (the glowing meshes as they stand now: some arrive late);
    body: the Earth's body mesh (its depth hides the far side). w, h: the canvas in device px. */
export function createGlow({ renderer, scene, camera, sources, body, profile, w, h, look = GLOW_LOOK, tone = 'own' }) {
  if (!glowSupported(renderer)) return null;
  const P = GLOW_PROFILES[profile] ?? GLOW_PROFILES.desktop;
  const uGlowPx = { value: 1 / P.scale };
  const gains = { ...look.gain };

  // ---------------------------------------------------------------- the twins (the source's draw set)
  const pairs = [];           // { src, twin }
  const twins = { values: () => pairs.map(p => p.twin), get: src => pairs.find(p => p.src === src)?.twin };
  function twinOf(src, key, blend, geometry = null) {   // geometry: the source's own smaller set of what glows, where it has one
    const m = src.material;
    const material = new THREE.ShaderMaterial({
      glslVersion: m.glslVersion, defines: { ...m.defines, GLOW: 1 },
      uniforms: { ...m.uniforms, uGlowPx, uGlowGain: { value: gains[key] ?? 1 } },   // the same holders: every value is the source's own
      vertexShader: m.vertexShader, fragmentShader: m.fragmentShader,
      transparent: true, depthWrite: false, depthTest: m.depthTest, side: m.side,
      blending: THREE.CustomBlending, blendEquation: blend === 'max' ? THREE.MaxEquation : THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    const twin = new THREE.Mesh(geometry ?? src.geometry, material);
    twin.frustumCulled = false; twin.renderOrder = src.renderOrder; twin.layers.set(GLOW_LAYER);
    twin.userData.glowKey = key;
    src.parent.add(twin);
    pairs.push({ src, twin, own: geometry !== null });
    return twin;
  }
  const bodyTwin = new THREE.Mesh(body.geometry, new THREE.ShaderMaterial({
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }',
    colorWrite: false, depthWrite: true, depthTest: true,
  }));
  bodyTwin.frustumCulled = false; bodyTwin.renderOrder = body.renderOrder; bodyTwin.layers.set(GLOW_LAYER);
  body.parent.add(bodyTwin);
  /** Twin whatever glows now (call when a source may have arrived: the fine dots, the aurora). */
  function adopt() { for (const s of sources()) if (s && !twins.get(s.mesh)) twinOf(s.mesh, s.key, s.blend, s.geometry ?? null); }
  /** Keep each twin in step with its source (a mesh hidden, or given new geometry). No allocation. */
  let sinceAdopt = 0;
  function sync() {
    if (++sinceAdopt >= 120) { sinceAdopt = 0; adopt(); }   // a source nobody announced still joins within two seconds
    for (let i = 0; i < pairs.length; i++) {
      const { src, twin, own } = pairs[i];
      twin.visible = src.visible;
      if (!own && twin.geometry !== src.geometry) twin.geometry = src.geometry;
    }
    bodyTwin.visible = body.visible;
  }

  // ---------------------------------------------------------------- the chain
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: TRI_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  const downU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } };
  const upU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uK: { value: look.spread } };
  const layerU = { tSrc: { value: null }, uStrength: { value: 0 }, uTone: { value: TONES[tone] ?? 0 } };
  const additive = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const downMat = pass(DOWN_FRAG, downU), upMat = pass(UP_FRAG, upU, additive), lastMat = pass(UP_FRAG, upU);   // lastMat: the same tent, written, not added
  const layerMat = pass(LAYER_FRAG, layerU, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor });
  const passScene = new THREE.Scene(), passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const passMesh = new THREE.Mesh(tri, downMat); passMesh.frustumCulled = false; passScene.add(passMesh);
  /* the layer: in the scene, after the rain (13) and before the copy's veil (100) */
  const layer = new THREE.Mesh(tri, layerMat);
  layer.frustumCulled = false; layer.renderOrder = 50; layer.visible = false;
  scene.add(layer);

  let targets = [], sizes = [];
  let every = 1, tick = 0, fresh = false;   // fresh: the targets hold a blur of the current chain (not after a rebuild)
  function build(cw, ch) {
    for (const t of targets) t.dispose();
    sizes = glowSizes(cw, ch, P);
    targets = sizes.map(([tw, th], i) => new THREE.WebGLRenderTarget(tw, th, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: i === 0, stencilBuffer: false, generateMipmaps: false,
    }));
    uGlowPx.value = cw / sizes[0][0];
    layerU.tSrc.value = targets[0].texture; fresh = false;
  }
  build(w, h);

  // ---------------------------------------------------------------- frame
  const clearWas = new THREE.Color(), BLACK = new THREE.Color(0, 0, 0);
  let strength = 0, on = false, calls = 0, ready = false;
  function drawPass(material, target) {
    passMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(passScene, passCam);
    calls += renderer.info.render.calls;
  }
  /** Draw the source and blur it. Call before the frame's own render; leaves the renderer on the canvas. force: draw
      it now whatever the rate (a single frame drawn outside the loop must not show an older blur). */
  function render(force = false) {
    if (!on || !ready || strength <= 0) { layer.visible = false; fresh = false; return; }
    /* every: the source and its blur are drawn again only every `every`-th frame (the speed governor's first saving
       on the glow): between them the layer shows the last blur, a frame or two old, which a soft glow hides */
    if (fresh && every > 1 && !force && (++tick % every) !== 0) { layerU.uStrength.value = look.strength * strength; layer.visible = true; return; }
    sync();
    const autoClear = renderer.autoClear, alphaWas = renderer.getClearAlpha();
    renderer.getClearColor(clearWas);
    calls = 0;
    // 1. the source: the twins alone, light only
    renderer.setClearColor(BLACK, 1);
    renderer.autoClear = true;
    renderer.setRenderTarget(targets[0]);
    camera.layers.set(GLOW_LAYER);
    renderer.render(scene, camera);
    camera.layers.set(0);
    calls += renderer.info.render.calls;
    // 2. down the chain, then back up, each level added to the one above
    renderer.autoClear = false;
    for (let i = 1; i < targets.length; i++) {
      downU.tSrc.value = targets[i - 1].texture; downU.uTexel.value.set(1 / sizes[i - 1][0], 1 / sizes[i - 1][1]);
      drawPass(downMat, targets[i]);
    }
    upU.uK.value = look.spread;
    for (let i = targets.length - 1; i >= 2; i--) {
      upU.tSrc.value = targets[i].texture; upU.uTexel.value.set(1 / sizes[i][0], 1 / sizes[i][1]);
      drawPass(upMat, targets[i - 1]);
    }
    /* the last step up: level 1's sum, spread once more, WRITTEN over the source (which the chain has finished with).
       The layer then reads that half-size picture once per pixel, in place of a nine-tap tent at full size. */
    upU.uK.value = 1;
    upU.tSrc.value = targets[1].texture; upU.uTexel.value.set(1 / sizes[1][0], 1 / sizes[1][1]);
    drawPass(lastMat, targets[0]);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearWas, alphaWas);
    renderer.autoClear = autoClear;
    layerU.uStrength.value = look.strength * strength;
    layer.visible = true; fresh = true;
  }
  /** Compile the glow's programs off the frame (the twins against the source target, the layer against the canvas). */
  async function prepare() {
    adopt(); sync();
    if (typeof renderer.compileAsync !== 'function') { ready = true; return; }
    const pre = new THREE.Scene();
    for (const twin of twins.values()) { const m = new THREE.Mesh(twin.geometry, twin.material); m.frustumCulled = false; pre.add(m); }
    { const m = new THREE.Mesh(bodyTwin.geometry, bodyTwin.material); m.frustumCulled = false; pre.add(m); }
    for (const material of [downMat, upMat, lastMat]) { const m = new THREE.Mesh(tri, material); m.frustumCulled = false; pre.add(m); }
    const canvasSide = new THREE.Scene();
    { const m = new THREE.Mesh(tri, layerMat); m.frustumCulled = false; canvasSide.add(m); }
    try {
      renderer.setRenderTarget(targets[0]);
      const a = renderer.compileAsync(pre, camera);
      renderer.setRenderTarget(null);
      const b = renderer.compileAsync(canvasSide, passCam);
      await Promise.race([Promise.all([a, b]), new Promise(resolve => setTimeout(resolve, 1500))]);
    } catch { /* fail open: the first glow frame compiles what is missing */ } finally { renderer.setRenderTarget(null); }
    ready = true;
  }
  return {
    layer, prepare, render, adopt,
    resize(cw, ch) { if (Math.round(cw * P.scale) !== sizes[0][0] || Math.round(ch * P.scale) !== sizes[0][1]) build(cw, ch); },
    /** on: drawn at all. k: 0..1, its share (the fade in). */
    set(isOn, k = 1) { on = isOn; strength = Math.max(0, Math.min(1, k)); if (!on) layer.visible = false; },
    /** Draw the source every n-th frame (1: every frame). */
    setEvery(n) { every = Math.max(1, Math.round(n) || 1); },
    setGain(key, v) { gains[key] = v; for (const t of twins.values()) if (t.userData.glowKey === key) t.material.uniforms.uGlowGain.value = v; },
    setLook({ strength: s, spread } = {}) { if (Number.isFinite(s)) look = { ...look, strength: s }; if (Number.isFinite(spread)) look = { ...look, spread }; },
    setTone(name) { if (name in TONES) layerU.uTone.value = TONES[name]; },
    dispose() { for (const t of targets) t.dispose(); for (const { twin } of pairs) { twin.parent?.remove(twin); twin.material.dispose(); } bodyTwin.parent?.remove(bodyTwin); scene.remove(layer); },
    debug: () => ({ on, ready, every, order: layer.renderOrder, k: +strength.toFixed(3), strength: look.strength, spread: look.spread, tone: Object.keys(TONES)[layerU.uTone.value], scale: P.scale, sizes: sizes.map(s => s.join('x')), sources: pairs.map(p => p.twin.userData.glowKey), instances: pairs.map(p => p.twin.geometry.instanceCount ?? null), calls, drawn: layer.visible }),
  };
}
