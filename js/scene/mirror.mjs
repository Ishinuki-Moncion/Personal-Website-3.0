/* What is in the ring, for the water (the owner's picks R2 and R7, 24 December 2026): the Earth, the Japan map or the Tokyo picture, and
 * everything that moves in them, stands upside down in the water under the ring.
 *
 * The water needs a soft picture only (weather.mjs reads it through its mipmaps), so what is in the ring is drawn once more into a small square
 * of its own, the disc filling it to 1 / MPAD, by a camera that looks as the page's does. Every second frame is enough for it; the speed
 * governor can make it every fourth. The lite tier has none: there the water mirrors the ring's line and halo alone.
 *
 * WHO IS IN IT: the globe's own meshes and whatever stands on the Earth (the clouds, the aurora, what lands later: found by itself), the map,
 * the Tokyo level's quad or its still. Not the orbit ring round the globe, which reaches past the disc, and nothing of the room.
 * three draws a layer of its own for this camera (LAYER); the page's camera sees everything as before.
 *
 * NO NEW PROGRAMS: three keeps a second copy of every program for a picture that is not the canvas, for its key holds the output's colour
 * space. This scene's shaders do that step by hand, so next.mjs gives the canvas the same (linear) output space, and one program serves both.
 * The sizes the shaders draw by (the lens, the resolution, the pixel ratio) are the square's while it is drawn, and the page's again after.
 *
 * NO WAIT WHERE A LEVEL IS SHOWN: a driver builds a program's pipeline anew for another kind of picture, at its first draw there (next.mjs THE FIRST DRAW). So
 * whatever is to stand in the water is drawn into a picture of this kind once, unseen, in a frame of its own, and stands there from then on (meet). */
import * as THREE from 'three';

const LAYER = 2;
/** The square's side in px, by the tier's detail; the lite tier has none. */
export const MIRROR_PX = { desktop: 768, phone: 384 };

/** px: the square's side; pad: MPAD (weather.mjs); first(o, target): draws o once into target, unseen, in a frame of its own, and resolves (null: no
    need to wait, the scene stands still). */
export function createMirror({ renderer, scene, globe, px, pad, first = () => null }) {
  const kind = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false };
  const target = new THREE.WebGLRenderTarget(px, px, { ...kind, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), one = new THREE.WebGLRenderTarget(1, 1, kind);
  const cam = new THREE.PerspectiveCamera(22, 1, 0.01, 50); cam.layers.set(LAYER);
  const known = new WeakSet([globe.orbit]); let waiting = 0;
  /** All of o is to stand in the water: each thing in it once it has met this kind of picture. Asked again every time, so what lands on it later is found.
      Resolves when what is new in it may be seen. */
  function meet(o) {
    const news = [];
    o?.traverse(c => {
      if (known.has(c)) return; known.add(c); if (!c.material) return;
      const met = first(c, one); if (!met) { c.layers.enable(LAYER); return; }
      waiting++; news.push(met.then(() => { waiting--; c.layers.enable(LAYER); }));
    });
    return Promise.all(news);
  }
  const lens = new THREE.Vector4(), res = new THREE.Vector2(), clear = new THREE.Color(), paper = new THREE.Matrix4(), map4 = new THREE.Vector4();
  let turn = 0, every = 2, draws = 0, calls = 0;
  /** A uniform of one of the things drawn, by its name (null: it has none). */
  const uniformOf = (o, name) => { let u = null; o?.traverse(c => { u ??= c.material?.uniforms?.[name] ?? null; }); return u; };

  /** Before the frame's own render, after the film's. map: the Japan map while it is seen; pic: the Tokyo level's quad while it is seen (null: not).
      now: draw it whatever the turn (a frame outside the loop: paused, still). True when it was drawn. */
  function draw({ map = null, pic = null, now = false } = {}) {
    if (!now && turn++ % every) return false;
    for (const m of globe.meshes) meet(m);
    meet(globe.earth); meet(map); meet(pic);
    const G = globe.U, L = G.uLens.value, v = globe.view(), r = px / 2 / pad, k = r / L.z;   // k: the square's pixels for one of the page's
    lens.copy(L); res.copy(G.uRes.value); const dpr = G.uDpr.value, obj = G.uObjPx.value;
    L.set(px / 2, px / 2, r, lens.w); G.uRes.value.set(px, px); G.uDpr.value = Math.max(0.75, dpr * k); G.uObjPx.value = obj * k;
    cam.position.set(0, 0, v.dist); cam.near = globe.camera.near; cam.far = globe.camera.far;
    cam.fov = 2 * Math.atan(Math.tan(Math.asin(1 / v.dist)) * pad) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const ink = map && uniformOf(map, 'uClipToWorld'), at = pic && uniformOf(pic, 'uMap');   // the map's paper finds its place by the camera; the film's quad by the page's pixels
    if (ink) { paper.copy(ink.value); ink.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); }
    if (at) { map4.copy(at.value); at.value.set(px / 2 - (lens.x - map4.x) * k, px / 2 - (lens.y - map4.y) * k, map4.z / k, map4.w / k); }
    const auto = renderer.autoClear, alpha = renderer.getClearAlpha(), was = renderer.getRenderTarget(); renderer.getClearColor(clear);
    renderer.setClearColor(0x000000, 1); renderer.autoClear = true; renderer.setRenderTarget(target);
    renderer.render(scene, cam); calls = renderer.info.render.calls; draws++;
    renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.setClearColor(clear, alpha);
    L.copy(lens); G.uRes.value.copy(res); G.uDpr.value = dpr; G.uObjPx.value = obj;
    if (ink) ink.value.copy(paper); if (at) at.value.copy(map4);
    return true;
  }
  return {
    draw, meet, texture: target.texture, px,
    /** Every so many frames (2; the governor's step for a slow machine: 4). */
    setEvery(n) { every = n; },
    debug: () => ({ px, every, draws, calls, waiting }),
  };
}
