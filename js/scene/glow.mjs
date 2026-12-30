import * as THREE from 'three';
import { GLOW_LOOK, GLOW_PROFILES, glowSizes } from './glow-math.mjs?v=1';

export const GLOW_LAYER = 1;

const TRI_VERT = `
  varying vec2 vUv;
  void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DOWN_FRAG = `
  uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  vec3 at(float x, float y){ return texture2D(tSrc, vUv + uTexel * vec2(x, y)).rgb; }
  void main(){
    vec3 e = at(0.0, 0.0);
    vec3 corners = at(-2.0, 2.0) + at(2.0, 2.0) + at(-2.0, -2.0) + at(2.0, -2.0);
    vec3 edges = at(0.0, 2.0) + at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0);
    vec3 inner = at(-1.0, 1.0) + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0);
    gl_FragColor = vec4(max(e * 0.125 + corners * 0.03125 + edges * 0.0625 + inner * 0.125, 0.0), 1.0);
  }`;
const TENT = `
  vec3 tent(sampler2D t, vec2 uv, vec2 px){
    vec3 s = texture2D(t, uv).rgb * 4.0;
    s += (texture2D(t, uv + vec2(px.x, 0.0)).rgb + texture2D(t, uv - vec2(px.x, 0.0)).rgb + texture2D(t, uv + vec2(0.0, px.y)).rgb + texture2D(t, uv - vec2(0.0, px.y)).rgb) * 2.0;
    s += texture2D(t, uv + px).rgb + texture2D(t, uv - px).rgb + texture2D(t, uv + vec2(px.x, -px.y)).rgb + texture2D(t, uv + vec2(-px.x, px.y)).rgb;
    return s / 16.0;
  }`;
const UP_FRAG = `
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
  ${TENT}
  void main(){ gl_FragColor = vec4(tent(tSrc, vUv, uTexel) * uK, 1.0); }`;
const LAYER_FRAG = `
  uniform sampler2D tSrc; uniform float uStrength; varying vec2 vUv;
  vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
  // the scene's own roll-off (globe.mjs tonemap, weather.mjs encode): by the brightest channel, so the hue is kept
  vec3 rollOff(vec3 c){ float m = max(max(c.r, c.g), c.b); return m > 1e-5 ? c * ((1.0 - exp(-m)) / m) : c; }
  // interleaved gradient noise (Jimenez 2014), 0..1
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main(){
    vec3 b = max(texture2D(tSrc, vUv).rgb, 0.0) * uStrength;   // one read: the chain's last step already spread it (render)
    vec3 c = rollOff(b);
    gl_FragColor = vec4(toSRGB(c) + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }`;

export function glowSupported(renderer) {
  return renderer.capabilities.isWebGL2 !== false && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
}
export function createGlow({ renderer, scene, camera, sources, body, profile, w, h, look = GLOW_LOOK }) {
  if (!glowSupported(renderer)) return null;
  const P = GLOW_PROFILES[profile] ?? GLOW_PROFILES.desktop;
  const uGlowPx = { value: 1 / P.scale };
  const gains = { ...look.gain };

  const pairs = [];
  const twins = { values: () => pairs.map(p => p.twin), get: src => pairs.find(p => p.src === src)?.twin };
  function twinOf(src, key, blend, geometry = null) {
    const m = src.material;
    const material = new THREE.ShaderMaterial({
      glslVersion: m.glslVersion, defines: { ...m.defines, GLOW: 1 },
      uniforms: { ...m.uniforms, uGlowPx, uGlowGain: { value: gains[key] ?? 1 } },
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
  function adopt() { for (const s of sources()) if (s && !twins.get(s.mesh)) twinOf(s.mesh, s.key, s.blend, s.geometry ?? null); }
  let sinceAdopt = 0;
  function sync() {
    if (++sinceAdopt >= 120) { sinceAdopt = 0; adopt(); }
    for (let i = 0; i < pairs.length; i++) {
      const { src, twin, own } = pairs[i];
      twin.visible = src.visible;
      if (!own && twin.geometry !== src.geometry) twin.geometry = src.geometry;
    }
    bodyTwin.visible = body.visible;
  }

  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: TRI_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  const downU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } };
  const upU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uK: { value: look.spread } };
  const layerU = { tSrc: { value: null }, uStrength: { value: 0 } };
  const additive = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const downMat = pass(DOWN_FRAG, downU), upMat = pass(UP_FRAG, upU, additive), lastMat = pass(UP_FRAG, upU);
  const layerMat = pass(LAYER_FRAG, layerU, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor });
  const passScene = new THREE.Scene(), passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const passMesh = new THREE.Mesh(tri, downMat); passMesh.frustumCulled = false; passScene.add(passMesh);
  const layer = new THREE.Mesh(tri, layerMat);
  layer.frustumCulled = false; layer.renderOrder = 50; layer.visible = false;
  scene.add(layer);

  let targets = [], sizes = [];
  let every = 1, tick = 0, fresh = false;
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

  const clearWas = new THREE.Color(), BLACK = new THREE.Color(0, 0, 0);
  let strength = 0, on = false, calls = 0, ready = false;
  function drawPass(material, target) {
    passMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(passScene, passCam);
    calls += renderer.info.render.calls;
  }
  function render(force = false) {
    if (!on || !ready || strength <= 0) { layer.visible = false; fresh = false; return; }
    if (fresh && every > 1 && !force && (++tick % every) !== 0) { layerU.uStrength.value = look.strength * strength; layer.visible = true; return; }
    sync();
    const autoClear = renderer.autoClear, alphaWas = renderer.getClearAlpha();
    renderer.getClearColor(clearWas);
    calls = 0;
    renderer.setClearColor(BLACK, 1);
    renderer.autoClear = true;
    renderer.setRenderTarget(targets[0]);
    camera.layers.set(GLOW_LAYER);
    renderer.render(scene, camera);
    camera.layers.set(0);
    calls += renderer.info.render.calls;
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
    upU.uK.value = 1;
    upU.tSrc.value = targets[1].texture; upU.uTexel.value.set(1 / sizes[1][0], 1 / sizes[1][1]);
    drawPass(lastMat, targets[0]);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearWas, alphaWas);
    renderer.autoClear = autoClear;
    layerU.uStrength.value = look.strength * strength;
    layer.visible = true; fresh = true;
  }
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
    } catch {  } finally { renderer.setRenderTarget(null); }
    ready = true;
  }
  const warmedSet = new WeakSet();
  async function warm(s) {
    const twin = twins.get(s.mesh) ?? twinOf(s.mesh, s.key, s.blend, s.geometry ?? null);
    warmedSet.add(s.mesh);
    if (typeof renderer.compileAsync !== 'function') return;
    const pre = new THREE.Scene(), m = new THREE.Mesh(twin.geometry, twin.material);
    m.frustumCulled = false; pre.add(m);
    const was = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(targets[0]);
      const a = renderer.compileAsync(pre, camera);
      renderer.setRenderTarget(was);
      await Promise.race([a, new Promise(resolve => setTimeout(resolve, 1500))]);
    } catch {  } finally { renderer.setRenderTarget(was); }
  }
  return {
    layer, prepare, render, adopt, warm,
    warmed: mesh => warmedSet.has(mesh),
    resize(cw, ch) { if (Math.round(cw * P.scale) !== sizes[0][0] || Math.round(ch * P.scale) !== sizes[0][1]) build(cw, ch); },
    set(isOn, k = 1) { on = isOn; strength = Math.max(0, Math.min(1, k)); if (!on) layer.visible = false; },
    setEvery(n) { every = Math.max(1, Math.round(n) || 1); },
    dispose() { for (const t of targets) t.dispose(); for (const { twin } of pairs) { twin.parent?.remove(twin); twin.material.dispose(); } bodyTwin.parent?.remove(bodyTwin); scene.remove(layer); },
    debug: () => ({ on, ready, every, order: layer.renderOrder, k: +strength.toFixed(3), strength: look.strength, spread: look.spread, tone: 'own', scale: P.scale, sizes: sizes.map(s => s.join('x')), sources: pairs.map(p => p.twin.userData.glowKey), instances: pairs.map(p => p.twin.geometry.instanceCount ?? null), calls, drawn: layer.visible }),
  };
}
