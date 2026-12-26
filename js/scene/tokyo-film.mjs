/* The Tokyo level's FILM. The level's meshes (their own scene, `level`) are drawn into a half-float picture the size of the ring,
 * in LINEAR light with room above white; then one quad in the page's scene develops it into the ring: its bloom, an exposure, a
 * shoulder that keeps hue, a light grade, the glass at the rim, the sRGB step and a dither last. The film's pixels are the
 * page's own (the ring stands at the same fraction of a pixel on both), so what is drawn is what is seen, one to one.
 * - SMOOTH EDGES. While the view holds still each frame is drawn a fraction of a pixel aside and the frames are averaged, what
 *   was there held inside what is there now, so what moves leaves no trail (four samples a pixel cost far more).
 * - BLOOM. Half-size steps down and back up, only for an hour that has any: by day there is none, and the passes do not run.
 * - THE FILM'S LIGHT (the owner's pick "The mix", 24 December 2026; look.mjs, LOOK.tokyo). By night the lamps go amber, what is not lit goes teal, and
 *   smoke the colour of the lamps thickens toward the horizon, over the city and low in the clear sky. It leaves as the Sun climbs: by day the picture
 *   is as it was. The sky keeps its own blue through the blue hour: the smoke comes up in it as it gets dark.
 * Where a device cannot draw to a half-float picture there is no film (createFilm returns null) and the level is not built. */
import * as THREE from 'three';
import { LOOK, num, vec3 } from './look.mjs?v=2';

const TRI = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/* the first step down weighs down single hot pixels, so a lit window a pixel wide does not flash as the view turns */
const DOWN = first => /* glsl */`
  uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
  vec3 at(float x, float y){ return texture2D(t, vUv + px * vec2(x, y)).rgb; }
  float w(vec3 c){ return ${first ? '1.0 / (1.0 + max(max(c.r, c.g), c.b))' : '1.0'}; }
  void main(){
    vec3 a = (at(-2.0, 2.0) + at(0.0, 2.0) + at(-2.0, 0.0) + at(0.0, 0.0)) * 0.25, b = (at(0.0, 2.0) + at(2.0, 2.0) + at(0.0, 0.0) + at(2.0, 0.0)) * 0.25;
    vec3 c = (at(-2.0, 0.0) + at(0.0, 0.0) + at(-2.0, -2.0) + at(0.0, -2.0)) * 0.25, d = (at(0.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(2.0, -2.0)) * 0.25;
    vec3 e = (at(-1.0, 1.0) + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0)) * 0.25;
    float wa = w(a) * 0.125, wb = w(b) * 0.125, wc = w(c) * 0.125, wd = w(d) * 0.125, we = w(e) * 0.5;
    gl_FragColor = vec4(min((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), vec3(60.0)), 1.0);
  }`;
const UP = /* glsl */`
  uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv;
  void main(){
    vec3 s = texture2D(t, vUv).rgb * 4.0;
    s += (texture2D(t, vUv + vec2(px.x, 0.0)).rgb + texture2D(t, vUv - vec2(px.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, px.y)).rgb + texture2D(t, vUv - vec2(0.0, px.y)).rgb) * 2.0;
    s += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb;
    gl_FragColor = vec4(s / 16.0 * k, 1.0);
  }`;
/* the average of the still frames: what was there, held inside what is there now (its 3 x 3 neighbours, a little wider) */
const STEADY = /* glsl */`
  uniform sampler2D t, h; uniform vec2 px; uniform float k; varying vec2 vUv;
  float mx(vec3 c){ return max(max(c.r, c.g), c.b); }
  vec4 tm(vec4 c){ c = max(c, 0.0); return vec4(c.rgb / (1.0 + mx(c.rgb)), c.a); }
  void main(){
    vec4 c = texture2D(t, vUv); if (k > 0.99) { gl_FragColor = c; return; }
    vec4 a = vec4(9.0), b = vec4(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 n = tm(texture2D(t, vUv + px * vec2(x, y))); a = min(a, n); b = max(b, n); }
    vec4 w = (b - a) * 0.6 + 0.02, p = clamp(tm(texture2D(h, vUv)), a - w, min(b + w, max(b, vec4(0.94))));
    gl_FragColor = mix(vec4(p.rgb / max(1.0 - mx(p.rgb), 0.004), p.a), c, k);
  }`;
/* light to the screen: straight up to 0.55, then a shoulder that never reaches 1, by the brightest channel, so the hue does not
   move (the scene's own rule; two standard curves turned the amber by 10 and 16 degrees and were put aside). The very hottest
   cores go pale toward white after the sRGB step, where mixing with grey moves no hue. */
const DEVELOP = /* glsl */`
  uniform vec4 uGrade; uniform vec3 uShade, uHigh;   // exposure, bloom, contrast, saturation; the shadows' and the lights' own tint
  vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
  float sh(float x){ return x < 0.55 ? x : 0.55 + 0.45 * (1.0 - exp(-(x - 0.55) / 0.45)); }
  vec3 graded(vec3 c){
    c *= uGrade.x; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, uGrade.w), 0.0) * mix(uShade, uHigh, smoothstep(0.02, 0.55, l));
    return pow(max(c, 0.0) / 0.18, vec3(uGrade.z)) * 0.18;   // contrast round middle grey
  }
  vec3 toScreen(vec3 c){ float m = max(max(c.r, c.g), max(c.b, 1e-5)), v = sh(m); vec3 s = toSRGB(c * (v / m)); return mix(s, vec3(max(max(s.r, s.g), s.b)), 0.50 * smoothstep(0.9, 7.0, m)); }`;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
/* The film's light. uNight: how much of it there is, where the horizon stands in the ring, how much light of its own the sky has (dawn, dusk), and how much of
   its deep blue (the blue hour); uBow: how far the horizon bows down toward the ring's sides under the lens (at x, uBow x x). c: the graded
   picture, linear; p: its place in the ring, y up. (tokyo-relight.mjs filmed is its twin off the GPU, for the ground, without the smoke.) */
const FILMED = /* glsl */`
  uniform vec4 uNight; uniform float uBow;
  vec3 filmed(vec3 c, vec2 p){
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), blue = c.b / max(c.r, 1e-4), y = p.y - uNight.y, over = smoothstep(-0.02, 0.012, y + uBow * p.x * p.x), own = uNight.z * over;   // over: over the horizon, wherever it stands there
    vec3 cool = mix(l * vec3(0.66, 1.10, 1.14), c, own);   // a cool light stays cool; the pale blues of a lit sky stay as they are (teal, they drew a green line between its blue and its gold)
    vec3 lamp = l * mix(${vec3(LOOK.tokyo.lamp)}, ${vec3(LOOK.tokyo.lampBright)}, smoothstep(0.20, 1.2, l));
    vec3 lit = mix(mix(lamp, c * vec3(1.15, 0.94, 0.68), ${num(LOOK.tokyo.ownColours)}), cool, 0.85 * smoothstep(mix(0.62, 0.26, own), mix(0.92, 1.25, own), blue));   // in a lit sky the gold goes over into the blue by way of rose, slowly
    vec3 g = mix(mix(l * ${vec3(LOOK.tokyo.dark)}, c, own), lit, smoothstep(0.018, 0.22, l));   // (the dark of a lit sky is its own, not teal: it had left a green strip along the evening's horizon)
    float far = smoothstep(-0.74, 0.0, y) * (1.0 - 0.70 * smoothstep(0.04, 0.83, y));
    g = mix(g, ${vec3(LOOK.tokyo.smoke)} * (0.42 + 1.1 * min(l, 1.0)), far * ${num(LOOK.tokyo.smokeK)}) + vec3(0.0010, 0.0026, 0.0030);
    float eve = uNight.w * over;
    return mix(g, c, 0.94 * smoothstep(1.05, 1.50, blue) * smoothstep(mix(0.045, 0.0, eve), mix(0.17, 0.004, eve), l));   // a bright blue is the sky's own; in the blue hour a deep one too
  }
  // what stands behind the clear night's sky, which is thin (its stars come through): the smoke low down, a little teal high up; for the screen. Over the
  // horizon only: in the fall the city is a disc with a soft rim, and there is no sky behind that
  vec3 behind(vec2 p){
    float y = p.y - uNight.y, u = clamp((y + 0.07) / 0.95, 0.0, 1.0); vec3 c = smoothstep(-0.16, -0.06, y) * (${vec3(LOOK.tokyo.sky)} * exp(-u * 4.6) + vec3(0.0023, 0.0114, 0.0156) * smoothstep(0.0, 0.8, u));
    float m = max(max(c.r, c.g), c.b); return toSRGB(c * ((1.0 - exp(-m)) / max(m, 1e-5)));
  }`;
/** The averaging: how many places within the pixel a still picture is drawn at, how many a running view goes round, and a new frame's
    least share. The last two keep a view at rest at rest: going round 16 places at a share of 0.09, 13 % of the ring's pixels at noon
    went up and down by more than 8 levels (of 255), round 8 at 0.06 under 3 %. A smaller share would dim what moves. */
export const STEPS = 16, ROUND = 8, FLOOR = 0.06, FLOOR_RAIN = 0.34;
/** While the view rests, the bloom is spread every so many frames only (a soft thing: a car's light a frame late in it is not seen); while it moves, or
    rains, or a still picture is made, every frame. */
export const GLOW_EVERY = 2;

export function createFilm({ renderer, scene, U, order = 5.4 }) {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const level = new THREE.Scene(), eye = new THREE.Camera();   // the level's shaders place their own points: the camera is only asked for by three
  const HALF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const target = (w, h = w, more = {}) => new THREE.WebGLRenderTarget(w, h, { ...HALF, ...more });
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: TRI, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  const T = () => ({ value: null }), V2 = () => ({ value: new THREE.Vector2() });
  const dU = { t: T(), px: V2() }, uU = { t: T(), px: V2(), k: { value: 0.82 } }, sU = { t: T(), h: T(), px: V2(), k: { value: 1 } };
  const add = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const first = pass(DOWN(true), dU), down = pass(DOWN(false), dU), up = pass(UP, uU, add), steady = pass(STEADY, sU);
  const G = { uGrade: { value: new THREE.Vector4(1, 0, 1, 1) }, uShade: { value: new THREE.Vector3(1, 1, 1) }, uHigh: { value: new THREE.Vector3(1, 1, 1) } };
  const ps = new THREE.Scene(), pm = new THREE.Mesh(tri, first); pm.frustumCulled = false; ps.add(pm);

  const Q = { tFilm: T(), tBloom: T(), uLens: U.uLens, uRes: U.uRes, uDpr: U.uDpr, uMap: { value: new THREE.Vector4() }, uFade: { value: 0 }, uNight: { value: new THREE.Vector4() }, uBow: { value: 0 }, ...G };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: Q, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tFilm, tBloom; uniform vec4 uLens, uMap; uniform float uDpr, uFade; ${DEVELOP} ${FILMED}
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        /* whole up to the limb and faded over the ring's halo, which begins there: a bright picture that faded before it left a dark line */
        float d = length(gl_FragCoord.xy - uLens.xy), r = d / uLens.z, m = (1.0 - smoothstep(uLens.z - 0.2 * uDpr, uLens.z + 0.9 * uDpr, d)) * uFade;
        if (m < 0.004) discard;
        vec2 uv = (gl_FragCoord.xy - uMap.xy) * uMap.zw; vec4 f = texture2D(tFilm, uv);
        if (f.a < 0.003) discard;
        vec3 c = f.rgb / f.a; if (uGrade.y > 0.0) c += texture2D(tBloom, uv).rgb * uGrade.y;
        c = graded(c); vec2 p = (gl_FragCoord.xy - uLens.xy) / uLens.z; if (uNight.x > 0.0) c = mix(c, filmed(max(c, 0.0), p), uNight.x);
        // the globe's glass: the picture falls off a little toward the rim and takes the ring's own light on its edge
        c *= 1.0 - 0.34 * smoothstep(0.80, 1.0, r);
        c += vec3(0.0395, 0.8714, 1.0) * (0.05 * pow(min(r, 1.0), 26.0) + 0.012 * pow(min(r, 1.0), 7.0));
        gl_FragColor = vec4(toScreen(c) + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0) * (f.a * m);
        if (uNight.x > 0.0 && f.a < 1.0) gl_FragColor.rgb += behind(p) * (1.0 - f.a) * min(1.0, f.a * 5.0) * m * uNight.x;
      }`,
  }));
  quad.frustumCulled = false; quad.renderOrder = order; quad.visible = false; scene.add(quad);
  /* everything outside the ring is put out by depth before the level is drawn, so nothing of it is worked out there */
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uLens: U.uLens, uDpr: U.uDpr }, colorWrite: false, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, -1.0, 1.0); }', fragmentShader: 'uniform vec4 uLens; uniform float uDpr; void main(){ if (length(gl_FragCoord.xy - uLens.xy) < uLens.z + 1.5 * uDpr) discard; gl_FragColor = vec4(0.0); }',
  }));
  rim.frustumCulled = false; rim.renderOrder = -1; level.add(rim);

  let film = null, mips = [], hist = [], size = 0, at = 0, held = 0, keyWas = null, fresh = true, calls = 0, bloom = true, turn = 0, glowed = false, inX = 0, inY = 0;   // inX, inY: the ring's middle on the film
  function build(s) {
    for (const t of [film, ...mips, ...hist]) t?.dispose();
    size = s; held = 0; keyWas = null; film = target(s, s, { depthBuffer: true }); hist = [target(s), target(s)]; mips = [];
    for (let w = Math.round(s / 2); mips.length < 6 && w >= 12; w = Math.round(w / 2)) mips.push(target(w));
  }
  const run = (m, to) => { pm.material = m; renderer.setRenderTarget(to); renderer.render(ps, eye); calls += renderer.info.render.calls; };
  const lensWas = new THREE.Vector4(), resWas = new THREE.Vector2(), clearWas = new THREE.Color();
  return {
    level, quad,
    /** Draw the level on the film, average it, spread the bloom: before the frame's own render.
        key: the view in pixels (numbers that change by one when the picture moves a pixel); raining: the picture changes all over;
        burst: draws in one call (a scene that is not running gets its smooth picture at once). */
    render({ key, raining = false, burst = 1 }) {
      calls = 0; const L = U.uLens.value, s = Math.ceil((2 * L.z + 12) / 8) * 8; if (s !== size) build(s);
      lensWas.copy(L); resWas.copy(U.uRes.value); const ox = Math.floor(L.x) - s / 2, oy = Math.floor(L.y) - s / 2, auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(clearWas);
      const moved = !keyWas || key.length !== keyWas.length || key.some((v, i) => Math.abs(v - keyWas[i]) > 0.04); keyWas = key; if (moved) held = 0;
      U.uRes.value.set(s, s); renderer.setClearColor(0x000000, 0);
      for (let j = 0; j < burst; j++) {
        const i = held % (burst > 1 ? STEPS : ROUND) + 1; L.x = lensWas.x - ox + (held ? halton(i, 2) - 0.5 : 0); L.y = lensWas.y - oy + (held ? halton(i, 3) - 0.5 : 0);
        renderer.autoClear = true; renderer.setRenderTarget(film); renderer.render(level, eye); calls += renderer.info.render.calls; renderer.autoClear = false;
        sU.t.value = film.texture; sU.h.value = hist[at].texture; sU.px.value.set(1 / s, 1 / s); sU.k.value = held ? Math.max(raining ? FLOOR_RAIN : FLOOR, 1 / (held + 1)) : 1; at = 1 - at; run(steady, hist[at]); held++;
      }
      L.copy(lensWas); U.uRes.value.copy(resWas);
      const shot = hist[at], rest = burst === 1 && held > 2 && !raining && !fresh, due = n => !rest || turn % n === 0; turn++;
      const wants = bloom && G.uGrade.value.y > 0, glows = wants && (due(GLOW_EVERY) || !glowed); glowed = wants; fresh = false;
      if (glows) { dU.t.value = shot.texture; dU.px.value.set(1 / s, 1 / s); run(first, mips[0]); for (let i = 1; i < mips.length; i++) { dU.t.value = mips[i - 1].texture; dU.px.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); run(down, mips[i]); } }
      if (glows) for (let i = mips.length - 1; i > 0; i--) { uU.t.value = mips[i].texture; uU.px.value.set(1 / mips[i].width, 1 / mips[i].height); run(up, mips[i - 1]); }
      renderer.setRenderTarget(null); renderer.autoClear = auto; renderer.setClearColor(clearWas, alpha);
      Q.tFilm.value = shot.texture; Q.tBloom.value = mips[0].texture; Q.uMap.value.set(ox, oy, 1 / s, 1 / s); inX = lensWas.x - ox; inY = lensWas.y - oy;
    },
    /** The ring has moved on the page and nothing in it has changed (a scroll while paused): its picture goes along, undrawn. How far it
        then stands off the page's own pixels (0 to 0.5): a picture that comes to rest between them is worth drawing again. */
    place() { const m = Q.uMap.value; m.x = U.uLens.value.x - inX; m.y = U.uLens.value.y - inY; return Math.max(Math.abs(m.x - Math.round(m.x)), Math.abs(m.y - Math.round(m.y))); },
    /** The level's share of the ring (0: nothing is drawn, on the film or on the page). */
    setFade(a) { Q.uFade.value = a; quad.visible = a > 0.002; if (!quad.visible) fresh = true; },
    grade(g) { Q.uNight.value.set(g.film ?? 0, g.horizon ?? 0, g.sky ?? 0, g.evening ?? 0); Q.uBow.value = g.bow ?? 0; G.uGrade.value.set(g.exposure, bloom ? g.bloom : 0, g.contrast, g.sat); G.uShade.value.fromArray(g.shade); G.uHigh.value.fromArray(g.high); },
    /** The speed governor's step for a slow machine: no bloom. (The averaging stays: it costs next to nothing, and without it every edge shimmers.) */
    setPlain(v) { bloom = !v; },
    /** Its own passes' programs, ahead of the first frame: into(object) compiles for a half-float picture; the quad for the page. */
    compile(into, camera) { const g = new THREE.Group(); for (const m of [first, down, up, steady]) g.add(new THREE.Mesh(tri, m)); let page = null; try { page = renderer.compileAsync(quad, camera, scene).catch(() => {}); } catch { /* a driver that refuses: compiled when it is drawn */ } return [into(g), page]; },
    /** Its pictures are gone (a lost graphics context): the next frame starts afresh. */
    reset() { held = 0; keyWas = null; fresh = true; },
    /** Its passes, each as a draw of its own into a picture nobody sees (next.mjs THE FIRST DRAW). */
    passes: () => [first, down, up, steady].map(m => () => { const t = target(1); run(m, t); renderer.setRenderTarget(null); t.dispose(); }),
    calls: () => calls, held: () => held,
    debug: () => ({ size, held, mips: mips.length, bloom: +G.uGrade.value.y.toFixed(3), film: +Q.uNight.value.x.toFixed(3), horizon: +Q.uNight.value.y.toFixed(3), plain: !bloom, calls }),
  };
}
