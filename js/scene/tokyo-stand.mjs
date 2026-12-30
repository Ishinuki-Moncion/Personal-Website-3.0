import { onTheWays, wayIn } from './tokyo-places.mjs?v=1';
import { R_EARTH, layerRuns, makeCamera, project } from './tokyo.mjs?v=4';
import { blocksOf, seenSteps } from './tokyo-seen.mjs?v=2';
import { makeKit, kitMeshes, treeSpots, treeMesh, treeShades } from './tokyo-kit.mjs?v=3';
import { dressLow, onBeach, overflown, rooftops, roadTrees } from './tokyo-near.mjs?v=3';
import { sights, under } from './tokyo-sights.mjs?v=1';
import { plaza, plazaTrees } from './tokyo-square.mjs?v=1';
import { GINZA_CARS, avenueTrees, carsAt, crossing } from './tokyo-street.mjs?v=1';
import { SHIBUYA_CARS, scramble, squareTrees, trainsAt } from './tokyo-shibuya.mjs?v=1';

export const REACH = { yaw: [-7, 7], pitch: [-4, 4] };
export const SMALL = { desk: { r: 280, px: 1.0 }, phone: { r: 150, px: 1.4 } }, LOW_FAR = 4200;
const NOTHING = { drop: new Set() };

export function camsOf(v, { reachCams, walk, NEAR }) {
  const own = reachCams(v, ...walk, v.still ? null : REACH), way = wayIn(v), k = Number.isFinite(v.bend) ? 1 / (2 * v.bend) : 0, all = [...own.slice(0, 5), ...way, ...own.slice(5)];
  for (const c of all) { c.bk = k; c.fo = v.target; c.near = v.near || NEAR; }
  return { all, eyes: all.slice(0, 5 + way.length), k };
}
export function lowRoof(L, m) {
  const q = L.header.q, p = 3 * L.posStart[m], area = new Float32Array(256); let all = 0;
  for (let t = L.triStart[m]; t < L.triStart[m + 1]; t++) {
    const a = p + 3 * L.local[3 * t], b = p + 3 * L.local[3 * t + 1], c = p + 3 * L.local[3 * t + 2], W = L.W, ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
    const nz = Math.abs(ux * vy - uy * vx), n = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz); if (!(nz > 0.5 * n)) continue; const h = Math.min(255, Math.max(0, Math.floor((W[a + 2] + W[b + 2] + W[c + 2]) * q / 3 - L.ground[m]))); area[h] += nz; all += nz;
  }
  for (let h = 0, s = 0; h < 256; h++) { s += area[h]; if (s > all / 30) return h; }
  return 0;
}
export function* placeSight(p, { A, B = null, L = null, W = [] }, { cams, size, skip = () => false, buildingSeen, keepLow, topsOf, VEX }) {
  const v = p.view, e = cams.eyes[0].pos, fall = (x, y) => ((x - v.target[0]) ** 2 + (y - v.target[1]) ** 2) * cams.k + ((x - e[0]) ** 2 + (y - e[1]) ** 2) / (2 * R_EARTH), parts = [], files = [{ d: A, of: 0 }, ...(B ? [{ d: B, of: 1, low: true }] : []), ...W.map(w => ({ ...w, of: -1 }))];
  for (const { d, of: f, low } of files) {
    const own = topsOf(d); yield; const top = L ? own.slice() : own, height = L ? new Float32Array(d.height) : d.height, can = new Uint8Array(d.n); yield;
    if (L) for (let m = 0; m < L.n; m++) { if ((m & 127) === 127) yield; if (L.lod1Part[m] !== f) continue; const b = L.lod1Index[m]; top[b] = Math.max(top[b], L.top[m] - L.ground[m]); height[b] = Math.min(height[b], lowRoof(L, m)); }
    const near = low ? b => { const i = 2 * d.vertStart[d.ringStart[b]]; return keepLow(d.xy[i], d.xy[i + 1], cams.eyes[0], LOW_FAR, Math.min(80, v.half + 28)); } : f ? () => true : b => !skip(b);
    for (let b = 0; b < d.n; b++) { if ((b & 127) === 127) yield; if (near(b) && buildingSeen(d, b, top[b], cams.all, size) === 1) can[b] = 1; }
    parts.push({ ...blocksOf(d, top, b => can[b] === 1), height });
  }
  const seen = yield* seenSteps(cams.eyes.map(c => c.pos), parts, { vex: VEX, fall }); return [seen[0], B ? seen[1] : null, ...seen.slice(B ? 2 : 1)];
}
export function createStands(C) {
  const { THREE, U, phone, A, GR, VEX, NEAR } = C, sets = new Map(); let size = phone ? SMALL.phone : SMALL.desk;
  let lowP = null, turnNo = 0;
  const low = () => (lowP ??= C.loadLow().then(d => { d.ground.fill(0); return d; }).catch(e => { lowP = null; throw e; }));

  async function build(p, set) {
    if (phone) size = { ...SMALL.phone, px: SMALL.phone.px * (p.far || 1) };
    const v = p.view, cams = camsOf(v, C); set.eyes = cams.eyes; const eye = cams.eyes[0].pos, t0 = performance.now(), mark = k => { set.steps[k] = Math.round(performance.now() - t0); };
    const add = (m, bytes = 0) => { set.meshes.push(m); set.bytes += bytes; };
    const wardP = p.ward ? C.loadWard(p.id).catch(e => { if (v.own) throw e; set.bare = String(e).slice(0, 120); return null; }) : null; wardP?.catch(() => {});
    const parts = p.parts || [], gone = set.under = under(A, parts), modelsP = p.models ? C.loadModels(p.id).catch(e => { set.plain = String(e).slice(0, 120); return null; }) : null, lowly = phone ? null : low(); lowly?.catch(() => {});
    { const kit = makeKit(), list = (p.roofs || []).filter(b => C.atBay(b)); if (list.length) { await C.run(overflown(kit, A, list, C.TOWER), set); const g = new THREE.Group(); g.visible = false; for (const m of kitMeshes(kit, { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX })) g.add(m); C.root.add(g); set.early = g; } }
    const L = await modelsP; set.check(); const B = await lowly; set.check();
    const W = await wardP; set.check(); if (W) { await C.cover(p.id, W); set.check(); } mark('files');
    const [canA, canB, canW] = await C.run(placeSight(p, { A, B, L, W: W ? [{ d: W }] : [] }, { cams, size, skip: b => C.patched.has(b) || gone.has(b), buildingSeen: C.buildingSeen, keepLow: C.keepLow, topsOf: C.topsOf, VEX }), set); mark('sight');
    let hide = null;
    if (L) { const R = await C.buildModels(L, cams.eyes, size, set, { fronts: p.fronts, whole: true }); hide = R.hide; for (const [can, h] of [[canA, hide[0]], [canB, hide[1]]]) if (can) for (const b of h) can[b] = 0; for (const m of R.meshes) add(m); set.bytes += R.bytes; set.models = R.stats.buildings; mark('models'); }
    const ways = !phone ? null : onTheWays(v, C.views(), [0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.55, 0.64, 0.73, 0.82, 0.9]);
    for (const [file, d, can] of [[0, A, canA], [1, B, canB], [2, W, canW]]) if (d) {
      const M = await C.blocks(d, b => can[b] === 1, cams.eyes, size, set); add(M.mesh, M.bytes); set.blocks += M.count; if (M.lamps && d !== B) add(M.lamps); set.parts.push({ ...M.part, file }); if (d === W) set.ward = new Map(Array.from(M.part.of, b => { const v = 2 * d.vertStart[d.ringStart[b]]; return [`${d.xy[v]},${d.xy[v + 1]},${d.height[b]}`, b]; }));
      const Y = ways && await C.wayWalls(d, file, can, cams.eyes, ways, file ? [new Set(hide?.[file])] : [new Set(hide?.[0]), gone, C.patched], set); if (Y) { add(Y.mesh, Y.bytes); set.way.push(Y.mesh); set.walls += Y.walls; set.parts.push({ ...Y.part, file }); }
    } mark('blocks');
    const kit = makeKit(); await C.run(sights(kit, parts, GR), set); if (parts.includes('plaza')) plaza(kit); if (parts.includes('crossing')) crossing(kit); if (parts.includes('scramble')) scramble(kit);
    const done = new Set(hide?.[0]), wardRoofs = p.wardRoofs?.[phone ? 1 : 0] || []; for (const [d, can] of [[A, canA], [W, canW]]) if (d) await C.run(rooftops(kit, d, b => can[b] === 1 && (d === A || !wardRoofs.includes(b)), eye, { far: 1500, least: phone ? 4e-3 : 1.4e-3, done: d === A ? done : null }), set);
    for (const [d, list] of [[A, (p.roofs || []).filter(b => !done.has(b) && (canA[b] || C.atBay(b)))], [W, wardRoofs.filter(b => canW?.[b])]]) if (d && list.length) { await C.run(overflown(kit, d, list, C.TOWER), set); set.roofs.push(...list); } for (const q of p.decks || []) if (hide?.[0].includes(q.b)) dressLow(kit, q);
    { const k = makeKit(), list = phone ? [] : (p.roofs || []).filter(b => !done.has(b) && !canA[b] && !C.atBay(b)); if (list.length) { await C.run(overflown(k, A, list, C.TOWER), set); for (const m of kitMeshes(k, { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX })) { m.visible = false; add(m); set.far.push(m); } set.bytes += k.counts().bytes; set.roofs.push(...list); } }
    if (kit.counts().bytes) { for (const m of kitMeshes(kit, { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX })) add(m); set.bytes += kit.counts().bytes; } mark('kit');
    {
      const far = Math.min(620, v.dist * 0.6) / Math.max(1, Math.hypot(v.target[0] - eye[0], v.target[1] - eye[1])), spot = [eye[0] + (v.target[0] - eye[0]) * far, eye[1] + (v.target[1] - eye[1]) * far, phone ? 420 : 700], near = [];
      for (const d of W ? [A, W] : [A]) for (let b = 0; b < d.n; b++) { const v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1]; if (Math.hypot(d.xy[2 * v0] - spot[0], d.xy[2 * v0 + 1] - spot[1]) < spot[2] + 260) near.push([d.xy, v0, v1]); }
      const inside = (x, y) => near.some(([xy, v0, v1]) => { let on = false; for (let i = v0, w = v1 - 1; i < v1; w = i++) { const ay = xy[2 * i + 1], by = xy[2 * w + 1]; if ((ay > y) !== (by > y) && x < ((xy[2 * w] - xy[2 * i]) * (y - ay)) / (by - ay) + xy[2 * i]) on = !on; } return on; });
      const list = treeSpots({ parkAt: (x, y) => (onBeach(x, y, C.shoreAt(x, y)) ? 0 : C.groundAt('park', x, y, 0) / 255), landAt: C.shoreAt, builtAt: inside }, spot, { cap: phone ? 1500 : 5000 }); await C.rest(set);
      list.push(...roadTrees([...layerRuns('trunk'), ...layerRuns('primary')], spot, (x, y) => C.shoreAt(x, y) > 6 && !inside(x, y) && !(v.own && Math.hypot(x - v.own[0], y - v.own[1]) < v.own[2]))); if (parts.includes('crossing')) list.push(...avenueTrees().filter((_, i, l) => !inside(l[i - i % 5], l[i - i % 5 + 1]))); if (parts.includes('plaza')) list.push(...plazaTrees()); if (parts.includes('scramble')) list.push(...squareTrees());
      const close = [], rest = []; for (let i = 0; i < list.length; i += 5) (Math.hypot(list[i] - eye[0], list[i + 1] - eye[1], eye[2]) < 260 ? close : rest).push(...list.slice(i, i + 5));
      const on = { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX }; if (rest.length) add(treeMesh(rest, on), rest.length * 4); if (close.length) { add(treeMesh(close, { ...on, round: phone ? 1 : 2, near: true }), close.length * 4); } { const posts = kit.posts.filter(([x, y]) => Math.hypot(x - eye[0], y - eye[1], eye[2]) < 260); if (close.length || posts.length) add(treeShades(close, posts, on), (close.length / 5 + posts.length) * 84); } set.trees = list.length / 5;
    } mark('trees');
    { const q = [0, 0, 0], m = C.cars({ keep: (x, y) => cams.eyes.some(c => { project(c, x, y, -((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) * c.bk, q); return q[2] > c.near && q[2] < 9000 && Math.hypot(q[0], q[1]) < 1.06; }), eye }); if (m) add(m.mesh, m.bytes); } 
    { const on = { THREE, U, premul: C.premul, FRAG: C.FRAG, GLSL: C.GLSL, VEX }; for (const c of parts.includes('crossing') ? [carsAt(on, GINZA_CARS)] : parts.includes('scramble') ? [carsAt(on, SHIBUYA_CARS), trainsAt(on)] : []) add(c.mesh, c.bytes); } mark('cars');
    if (parts.includes('fuji')) add(C.fuji());
    if (C.compile) { await Promise.race([Promise.all(set.meshes.map(m => C.compile(m))), new Promise(r => setTimeout(r, 1500))]); mark('compiled'); }
    for (const m of [...set.meshes]) { set.check(); await C.prime(m); if (set.gone) release(m); } set.hide = hide; mark('primed');
  }

  function want(p, keep = []) {
    if (!p?.view) return null; let set = sets.get(p.id); if (set && set.state !== 'failed') { set.turn = ++turnNo; return set; }
    for (const [id, s] of sets) if (!keep.includes(id)) drop(id, s);
    set = { id: p.id, state: 'building', turn: ++turnNo, group: new THREE.Group(), meshes: [], bytes: 0, blocks: 0, models: 0, trees: 0, roofs: [], walls: 0, parts: [], way: [], under: [], early: null, far: [], shared: new WeakMap(), steps: {}, gone: false, check() { if (this.gone) throw new Error('let go'); } };
    sets.set(p.id, set); const T = performance.now();
    build(p, set).then(() => { set.check(); late(set); for (const m of set.meshes) set.group.add(m); set.group.visible = false; C.root.add(set.group); set.ms = Math.round(performance.now() - T); set.state = 'ready'; C.changed(set); },
      e => { if (set.gone) return; set.state = 'failed'; set.error = String(e).slice(0, 200); free(set); C.changed(set); });
    return set;
  }
  const release = m => { m.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); for (const t of m.userData.textures || []) t.dispose(); m.userData.back?.(); m.userData.back = null; };
  function late(set) { if (!set.early) return; C.root.remove(set.early); for (const m of [...set.early.children]) release(m); set.early.clear(); set.early = null; }
  function free(set) { late(set); C.root.remove(set.group); for (const m of set.meshes) release(m); set.meshes = []; set.far = []; set.group.clear(); }
  function drop(id, set = sets.get(id)) { if (!set) return; set.gone = true; sets.delete(id); free(set); C.changed(null); }
  return {
    want, drop,
    get: id => sets.get(id) || null, all: () => sets.values(), low,
    keepOnly(ids) { for (const [id, s] of [...sets]) if (!ids.includes(id)) drop(id, s); },
    forget() { this.keepOnly([]); lowP = null; },
    debug: () => [...sets.values()].map(s => ({ id: s.id, state: s.state, error: s.error ?? null, plain: s.plain ?? null, bare: s.bare ?? null, shown: s.group.visible, MB: +(s.bytes / 1e6).toFixed(2), blocks: s.blocks, models: s.models, trees: s.trees, roofs: s.roofs, walls: s.walls, ms: s.ms ?? null, steps: s.steps })),
  };
}
export { NOTHING };
