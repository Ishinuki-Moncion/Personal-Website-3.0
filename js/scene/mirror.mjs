import * as THREE from 'three';

const LAYER = 2;
export const MIRROR_PX = { desktop: 768, phone: 384 };

export function createMirror({ renderer, scene, globe, px, pad, first = () => null }) {
  const kind = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false };
  const target = new THREE.WebGLRenderTarget(px, px, { ...kind, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), one = new THREE.WebGLRenderTarget(1, 1, kind);
  const cam = new THREE.PerspectiveCamera(22, 1, 0.01, 50); cam.layers.set(LAYER);
  const known = new WeakSet([globe.orbit]); let waiting = 0;
  function meet(o) {
    const news = [];
    o?.traverse(c => {
      if (known.has(c)) return; known.add(c); if (!c.material) return;
      const met = first(c, one); if (!met) { c.layers.enable(LAYER); return; }
      waiting++; news.push(met.then(() => { waiting--; c.layers.enable(LAYER); }));
    });
    return Promise.all(news);
  }
  const lens = new THREE.Vector4(), res = new THREE.Vector2(), clear = new THREE.Color(), map4 = new THREE.Vector4();
  let turn = 0, every = 2, draws = 0, calls = 0;
  const uniformOf = (o, name) => { let u = null; o?.traverse(c => { u ??= c.material?.uniforms?.[name] ?? null; }); return u; };

  function draw({ map = null, pic = null, now = false } = {}) {
    if (!now && turn++ % every) return false;
    for (const m of globe.meshes) meet(m);
    meet(globe.earth); meet(map); meet(pic);
    const G = globe.U, L = G.uLens.value, v = globe.view(), r = px / 2 / pad, k = r / L.z;
    lens.copy(L); res.copy(G.uRes.value); const dpr = G.uDpr.value, obj = G.uObjPx.value;
    L.set(px / 2, px / 2, r, lens.w); G.uRes.value.set(px, px); G.uDpr.value = Math.max(0.75, dpr * k); G.uObjPx.value = obj * k;
    cam.position.set(0, 0, v.dist); cam.near = globe.camera.near; cam.far = globe.camera.far;
    cam.fov = 2 * Math.atan(Math.tan(Math.asin(1 / v.dist)) * pad) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const at = pic && uniformOf(pic, 'uMap');
    if (at) { map4.copy(at.value); at.value.set(px / 2 - (lens.x - map4.x) * k, px / 2 - (lens.y - map4.y) * k, map4.z / k, map4.w / k); }
    const auto = renderer.autoClear, alpha = renderer.getClearAlpha(), was = renderer.getRenderTarget(); renderer.getClearColor(clear);
    renderer.setClearColor(0x000000, 1); renderer.autoClear = true; renderer.setRenderTarget(target);
    renderer.render(scene, cam); calls = renderer.info.render.calls; draws++;
    renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.setClearColor(clear, alpha);
    L.copy(lens); G.uRes.value.copy(res); G.uDpr.value = dpr; G.uObjPx.value = obj;
    if (at) at.value.copy(map4);
    return true;
  }
  return {
    draw, meet, texture: target.texture, px,
    setEvery(n) { every = n; },
    debug: () => ({ px, every, draws, calls, waiting }),
  };
}
