import * as THREE from 'three';
import { LOOK, amberFilm, num, vec3 } from './look.mjs?v=4';

const A = amberFilm();

const TRI = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DOWN = first => `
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
const UP = `
  uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv;
  void main(){
    vec3 s = texture2D(t, vUv).rgb * 4.0;
    s += (texture2D(t, vUv + vec2(px.x, 0.0)).rgb + texture2D(t, vUv - vec2(px.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, px.y)).rgb + texture2D(t, vUv - vec2(0.0, px.y)).rgb) * 2.0;
    s += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb;
    gl_FragColor = vec4(s / 16.0 * k, 1.0);
  }`;
const STEADY = `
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
const DEVELOP = `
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
const FILMED = `
  uniform vec4 uNight, uMoonAt; uniform float uBow, uAmber, uMoonK;   // uMoonAt: the Moon's place in the ring, and its radii there across the way to the middle and along it; uMoonK: how much of it there is
  /* THE AMBER NIGHT (look.mjs): the lamps in the owner's two ambers, the dark in his teal. A light of a strong colour that is no lamp's keeps it (a sign, the bridge's seven colours, a tail light, the Tower's
     orange, the haze itself; the owner's word). was: what the film's light made of it before */
  /* a dim light that is warm stays warm: the haze's own edge had gone grey where it thinned out, because what is dim went teal */
  float warmth(vec3 c){ float hi = max(c.r, 1e-4); return smoothstep(0.30, 0.62, (hi - min(c.g, c.b)) / hi) * smoothstep(0.0, 0.08, min(c.r - c.g, c.g - c.b) / hi) * (1.0 - smoothstep(0.36, 0.56, c.g / hi)); }   // (the haze's deep orange alone: a street under its lamps keeps its teal shade)
  vec3 amberLit(vec3 c, float l, vec3 was){
    float hi = max(max(c.r, c.g), max(c.b, 1e-4)), lo = min(c.r, min(c.g, c.b)), sat = (hi - lo) / hi, order = min(c.r - c.g, c.g - c.b) / hi, deep = 1.0 - smoothstep(0.26, 0.42, c.g / max(c.r, 1e-4));
    float sign_ = smoothstep(0.52, 0.80, sat) * max(1.0 - smoothstep(0.02, 0.12, order), step(c.g, c.r) * step(c.b, c.g) * deep);
    vec3 lamp = l * mix(${vec3(A.lamp)}, ${vec3(A.lampBright)}, smoothstep(0.16, 0.95, l)), cool = l * vec3(0.74, 1.06, 1.06);
    vec3 a = mix(mix(lamp, c, ${num(A.own)}), cool, ${num(A.cool)} * smoothstep(0.75, 1.15, c.b / max(c.r, 1e-4)));
    return mix(a, mix(was, c, mix(0.45, 1.0, deep * step(0.02, order))), sign_);   // (the haze and the Tower: as the level drew them)
  }
  vec3 filmed(vec3 c, vec2 p){
    float amber_ = uAmber, l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(vec3(1.0), vec3(1.07, 1.03, 0.83), amber_ * (1.0 - smoothstep(0.02, 0.55, dot(c, vec3(0.2126, 0.7152, 0.0722)))));   // no blue in the amber night's shadows (the grade had just laid it there)
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), blue = c.b / max(c.r, 1e-4), y = p.y - uNight.y, over = smoothstep(-0.02, 0.012, y + uBow * p.x * p.x), own = max(uNight.z, 4.0 * uAmber * (1.0 - uAmber)) * over;   // over: over the horizon, wherever it stands there
    vec3 cool = mix(l * vec3(0.66, 1.10, 1.14), c, own);   // a cool light stays cool; the pale blues of a lit sky stay as they are (teal, they drew a green line between its blue and its gold)
    vec3 lamp = l * mix(${vec3(LOOK.tokyo.lamp)}, ${vec3(LOOK.tokyo.lampBright)}, smoothstep(0.20, 1.2, l));
    vec3 lit = mix(mix(lamp, c * vec3(1.15, 0.94, 0.68), ${num(LOOK.tokyo.ownColours)}), cool, 0.85 * smoothstep(mix(0.62, 0.26, own), mix(0.92, 1.25, own), blue));   // in a lit sky the gold goes over into the blue by way of rose, slowly
    lit = mix(lit, amberLit(c, l, lit), amber_);
    vec3 g = mix(mix(l * mix(${vec3(LOOK.tokyo.dark)}, ${vec3(A.dark)}, amber_), c, max(own, amber_ * max(over * (1.0 - smoothstep(0.95, 1.30, blue)), warmth(c) * smoothstep(-0.42, -0.05, y)))), lit, smoothstep(0.018, 0.22, l));   // (the dark of a lit sky is its own, not teal: it had left a green strip along the evening's horizon)
    float far = smoothstep(-0.74, 0.0, y) * (1.0 - 0.70 * smoothstep(0.04, 0.83, y));
    /* (by the amber night the smoke stands where the lights are, and the dark water keeps its teal) */
    /* THE CROSSING between the blue hour and the amber night, evening and morning: the new night's smoke is there with the first of it, or the brown smoke of the night before 29 December 2026 lay over the blue half way (and in own, above:
       half way the sky keeps the colours the level gives it). At both ends nothing of this is left */
    float soon_ = smoothstep(0.0, 0.22, uAmber);
    vec3 smoke = mix(${vec3(LOOK.tokyo.smoke)} * (0.42 + 1.1 * min(l, 1.0)), ${vec3(A.smoke.map(v => v * 0.62))} * (0.06 + 1.7 * min(l, 0.8)), soon_);
    g = mix(g, smoke, far * mix(${num(LOOK.tokyo.smokeK)}, ${num(A.smokeK)} * mix(smoothstep(0.004, 0.06, l), 1.0, smoothstep(-0.16, 0.0, y)), soon_)) + mix(vec3(0.0010, 0.0026, 0.0030), vec3(0.0006, 0.0034, 0.0044), amber_);
    float eve = uNight.w * over;
    g = mix(g, c, 0.94 * smoothstep(1.05, 1.50, blue) * smoothstep(mix(0.045, 0.0, eve), mix(0.17, 0.004, eve), l));   // a bright blue is the sky's own; in the blue hour a deep one too
    /* the Moon is no lamp of the city's: in the amber night it has its own colour outright, for beside the haze whatever is a little warm goes amber */
    if (uMoonK * amber_ <= 0.0) return g;
    vec2 u_ = uMoonAt.xy / max(length(uMoonAt.xy), 1e-4), d_ = p - uMoonAt.xy; float q_ = length(vec2(dot(d_, vec2(-u_.y, u_.x)) / uMoonAt.z, dot(d_, u_) / uMoonAt.w));   // 1 on its rim
    return mix(g, l0 * vec3(1.02, 1.0, 0.835), uMoonK * amber_ * (1.0 - smoothstep(0.98, 1.05, q_)) * smoothstep(0.08, 0.20, l0));
  }
  // what stands behind the clear night's sky, which is thin (its stars come through): the smoke low down, a little teal high up; for the screen. Over the
  // horizon only: in the fall the city is a disc with a soft rim, and there is no sky behind that
  vec3 behind(vec2 p){
    float y = p.y - uNight.y, u = clamp((y + 0.07) / 0.95, 0.0, 1.0); vec3 c = smoothstep(-0.16, -0.06, y) * mix(${vec3(LOOK.tokyo.sky)} * exp(-u * 4.6) + vec3(0.0023, 0.0114, 0.0156) * smoothstep(0.0, 0.8, u), ${vec3(A.smoke)} * ${num(A.behind[0])} * exp(-u * ${num(A.behind[1])}) + vec3(0.0012, 0.0098, 0.0128) * smoothstep(0.0, 0.7, u), smoothstep(0.0, 0.3, uAmber));
    float m = max(max(c.r, c.g), c.b); return toSRGB(c * ((1.0 - exp(-m)) / max(m, 1e-5)));
  }`;
export const STEPS = 16, ROUND = 8, FLOOR = 0.06, FLOOR_RAIN = 0.34;
export const GLOW_EVERY = 2;

export function createFilm({ renderer, scene, U, order = 5.4 }) {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const level = new THREE.Scene(), eye = new THREE.Camera();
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

  const Q = { tFilm: T(), tBloom: T(), uLens: U.uLens, uRes: U.uRes, uDpr: U.uDpr, uMap: { value: new THREE.Vector4() }, uFade: { value: 0 }, uNight: { value: new THREE.Vector4() }, uBow: { value: 0 }, uAmber: { value: 0 }, uMoonAt: { value: new THREE.Vector4(0, 0, 1, 1) }, uMoonK: { value: 0 }, ...G };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: Q, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: `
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
        c += mix(vec3(0.0395, 0.8714, 1.0), ${vec3(A.dark.map(v => v * 0.34))}, uAmber) * (0.05 * pow(min(r, 1.0), 26.0) + 0.012 * pow(min(r, 1.0), 7.0));   // (the thin pale ring's: a breath of teal)
        gl_FragColor = vec4(toScreen(c) + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0) * (f.a * m);
        if (uNight.x > 0.0 && f.a < 1.0) gl_FragColor.rgb += behind(p) * (1.0 - f.a) * min(1.0, f.a * 5.0) * m * uNight.x;
      }`,
  }));
  quad.frustumCulled = false; quad.renderOrder = order; quad.visible = false; scene.add(quad);
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uLens: U.uLens, uDpr: U.uDpr }, colorWrite: false, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, -1.0, 1.0); }', fragmentShader: 'uniform vec4 uLens; uniform float uDpr; void main(){ if (length(gl_FragCoord.xy - uLens.xy) < uLens.z + 1.5 * uDpr) discard; gl_FragColor = vec4(0.0); }',
  }));
  rim.frustumCulled = false; rim.renderOrder = -1; level.add(rim);

  let film = null, mips = [], hist = [], size = 0, at = 0, held = 0, keyWas = null, fresh = true, calls = 0, bloom = true, turn = 0, glowed = false, inX = 0, inY = 0;
  function build(s) {
    for (const t of [film, ...mips, ...hist]) t?.dispose();
    size = s; held = 0; keyWas = null; film = target(s, s, { depthBuffer: true }); hist = [target(s), target(s)]; mips = [];
    for (let w = Math.round(s / 2); mips.length < 6 && w >= 12; w = Math.round(w / 2)) mips.push(target(w));
  }
  const run = (m, to) => { pm.material = m; renderer.setRenderTarget(to); renderer.render(ps, eye); calls += renderer.info.render.calls; };
  const lensWas = new THREE.Vector4(), resWas = new THREE.Vector2(), clearWas = new THREE.Color();
  return {
    level, quad,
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
    place() { const m = Q.uMap.value; m.x = U.uLens.value.x - inX; m.y = U.uLens.value.y - inY; return Math.max(Math.abs(m.x - Math.round(m.x)), Math.abs(m.y - Math.round(m.y))); },
    setFade(a) { Q.uFade.value = a; quad.visible = a > 0.002; if (!quad.visible) fresh = true; },
    grade(g) { Q.uNight.value.set(g.film ?? 0, g.horizon ?? 0, g.sky ?? 0, g.evening ?? 0); Q.uBow.value = g.bow ?? 0; Q.uAmber.value = g.amber ?? 0; Q.uMoonK.value = g.moon ? g.moonK : 0; if (g.moon) Q.uMoonAt.value.set(...g.moon); G.uGrade.value.set(g.exposure, bloom ? g.bloom : 0, g.contrast, g.sat); G.uShade.value.fromArray(g.shade); G.uHigh.value.fromArray(g.high); },
    setPlain(v) { bloom = !v; },
    compile(into, camera) { const g = new THREE.Group(); for (const m of [first, down, up, steady]) g.add(new THREE.Mesh(tri, m)); let page = null; try { page = renderer.compileAsync(quad, camera, scene).catch(() => {}); } catch {  } return [into(g), page]; },
    reset() { held = 0; keyWas = null; fresh = true; },
    passes: () => [first, down, up, steady].map(m => () => { const t = target(1); run(m, t); renderer.setRenderTarget(null); t.dispose(); }),
    calls: () => calls, held: () => held,
    debug: () => ({ size, held, mips: mips.length, bloom: +G.uGrade.value.y.toFixed(3), film: +Q.uNight.value.x.toFixed(3), horizon: +Q.uNight.value.y.toFixed(3), plain: !bloom, calls }),
  };
}
