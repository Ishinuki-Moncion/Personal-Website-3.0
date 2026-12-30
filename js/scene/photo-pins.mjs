import * as THREE from 'three';
import { AREAS, latLonToXYZ } from './data/places.mjs?v=2';
import { OVER } from './look.mjs?v=4';

const WHERE = {
  'SOUTHERN KYUSHU': 'southern-kyushu', FUKUOKA: 'fukuoka', KYOTO: 'kyoto', 'KINKAKU-JI, KYOTO': 'kyoto', 'SHIBUYA, TOKYO': 'shibuya',
  'NEW YORK': 'new-york', 'COLORADO SPRINGS': 'colorado-springs', DENVER: 'denver', DALLAS: 'dallas',
};
const SPOT = { 'KINKAKU-JI, KYOTO': [35.0394, 135.7292] };
const REACH = {
  orbit: { japan: 520, 'new-york': 130, 'colorado-springs': 110, denver: 110, dallas: 130 },
  japan: { kyoto: 38, fukuoka: 38, shibuya: 38, 'southern-kyushu': 50 },
  tokyo: { shibuya: 0.8 },
};
export const LEVELS = {
  orbit: [
    { id: 'japan', name: 'Japan', region: 'jp', centre: [34.2, 135.2], at: [-70, -112], spread: [70, -22], phone: { at: [-34, -58], spread: [34, 20] } },
    { id: 'colorado-springs', lines: ['Colorado', 'Springs'], linesJa: ['コロラド', 'スプリングス'], at: [-92, 4], side: 'b', phone: { at: [-56, 8] } },
    { id: 'denver', at: [-26, -88], phone: { at: [-18, -52] } },
    { id: 'dallas', at: [-6, 78], side: 'b', phone: { at: [4, 48] } },
    { id: 'new-york', at: [34, -74], phone: { at: [30, -46] } },
  ],
  japan: [
    { id: 'southern-kyushu', lines: ['Southern', 'Kyushu'], at: [44, 20], side: 'b', mid: { at: [24, 32] }, phone: { at: [48, 40] } },
    { id: 'fukuoka', at: [-38, 38], written: true, mid: { at: [-24, 32] }, phone: { at: [-28, -4] } },
    { id: 'kyoto', at: [16, -90], comb: true, mid: { at: [14, -66] }, phone: { at: [60, 36], spread: [-43, 10] } },
    { id: 'shibuya', at: [128, -16], side: 'b', mid: { at: [94, -2] }, phone: { at: [48, -32] } },
  ],
  tokyo: [{ id: 'shibuya', centre: [35.6595, 139.7005], at: [22, -96], side: 'r', phone: { at: [24, -69] } }],
};
const SIDES = [{ id: 'us', at: [38, -95] }, { id: 'jp', at: [35, 136] }];
const CROP = { '01': '72% 50%', '02': '38% 60%', '03': '64% 40%', '04': '30% 60%', '05': '42% 50%', '07': '70% 50%', '08': '50% 12%', '09': '26% 60%', '10': '34% 50%', '11': '56% 60%', 13: '50% 74%', 16: '52% 40%' };

export const WORDS = {
  en: { group: 'Photographs by place', open: (n, i, k) => `${n}: open photograph ${i} of ${k}`, many: (n, k) => `${n}: ${k} photographs. Show them`, photos: k => `${k} photos`, japan: 'Japan', us: 'USA' },
  ja: { group: '場所別の写真', open: (n, i, k) => `${n}：写真 ${i}/${k}`, many: (n, k) => `${n}：写真${k}枚`, photos: k => `${k}枚`, japan: '日本', us: '米国' },
};
export const SMALL = 200, FULL = 160;
export const setOf = (p, r) => (r >= SMALL ? p : (r >= FULL && p.mid) || p.phone);
export const sizeOf = (s, r) => (r < SMALL ? 36 : Math.round(Math.min(56, Math.max(44, 48 * s))));
export const scaleOf = (now, r) => (r < SMALL ? 1 : now / RING);
export function inside(L, x, y, half) {
  const dx = x - L.cx, dy = y - L.cy, d = Math.hypot(dx, dy), m = L.r - half;
  return d > m && d > 0 ? [L.cx + (dx * m) / d, L.cy + (dy * m) / d] : [x, y];
}
const DEG = Math.PI / 180, RING = 279, LEAST = { orbit: 64, japan: 110, tokyo: 104 }, IN_S = 0.7, OUT_S = 0.16, STEP_S = 0.08, SPREAD_S = 0.42, SVG = 'http://www.w3.org/2000/svg';
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;


export const halves = title => (title || '').split(/\s*\/\/\s*|,\s*(?=[\u3040-\u9fff])/).map(s => s.trim());
export function createPins({ globe, story, city, still, comp, strength, words = () => [], turnTo, redraw }) {
  const area = Object.fromEntries(AREAS.map(a => [a.id, a])), ja = /^ja\b/i.test(document.documentElement.lang || ''), T = ja ? WORDS.ja : WORDS.en;
  const make = (tag, cls, attrs = {}) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  const tiles = [...document.querySelectorAll('.gallery-grid .shot')];
  const shots = tiles.map((tile, i) => {
    const [latin, own = ''] = halves(tile.dataset.title), caption = latin.toUpperCase(), a = area[WHERE[caption]], file = tile.dataset.src || '';
    return { tile, i, caption, own, file, area: a || null, spot: SPOT[caption] || null, thumb: tile.querySelector('.media img')?.getAttribute('src') || file.replace('images/', 'images/thumbs/'), crop: CROP[(file.match(/(\d+)\.\w+$/) || [])[1]] || '50% 50%' };
  });
  const placed = shots.filter(s => s.area);
  const nameOf = s => (ja && s.own ? s.own : s.spot ? 'Kinkaku-ji, Kyoto' : s.area.name);

  const root = make('div', 'scene-pins scene-targets', { role: 'group', 'aria-label': T.group, lang: ja ? 'ja' : 'en' });
  for (const k in OVER) root.style.setProperty(k, OVER[k]);
  const node = (tag, to, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); to.appendChild(e); return e; };
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('aria-hidden', 'true'); root.appendChild(svg);
  const lens = node('circle', node('clipPath', svg, { id: 'scene-pins-ring' })), within = node('g', svg, { 'clip-path': 'url(#scene-pins-ring)' });
  const title = make('span', 'sp-name sp-title', { 'aria-hidden': 'true' }); root.appendChild(title);
  const write = (e, name, n = 0) => { e.textContent = n ? `${name} · ${n}` : name; };
  const heads = new Map();
  function headOf(pin, shot, cls, name, label, cursor, n) {
    const b = make('button', `sp-head ${cls}`, { type: 'button', 'aria-label': label, 'data-cursor': cursor }), crop = make('span', 'sp-crop'), img = make('i'), text = make('span', 'sp-name', { 'aria-hidden': 'true' });
    img.style.backgroundPosition = shot.crop; crop.appendChild(img); write(text, name, n); b.append(crop, text);
    if (pin.side) b.dataset.side = pin.side;
    return { b, img, src: shot.thumb, x: NaN, y: NaN, o: -1 };
  }
  const opens = s => T.open(nameOf(s), s.i + 1, shots.length);
  const place = (lat, lon) => ({ lat, lon, v: new THREE.Vector3().fromArray(latLonToXYZ(lat, lon)) });
  const off = (lat, lon, km, deg) => { const r = km / 6371 / DEG; return place(lat + r * Math.cos(deg * DEG), lon + (r * Math.sin(deg * DEG)) / Math.cos(lat * DEG)); };
  const circle = (lat, lon, km) => Array.from({ length: 36 }, (_, i) => off(lat, lon, km, i * 10));
  const levels = {};
  for (const [level, list] of Object.entries(LEVELS)) {
    levels[level] = [];
    for (const def of list) {
      const own = placed.filter(s => (def.region ? s.area.region === def.region : s.area.id === def.id));
      if (!own.length) continue;
      const a = area[def.id], [lat, lon] = def.centre || [a.lat, a.lon], name = def.name ? T.japan : ja ? nameOf(own.find(s => !s.spot) || own[0]) : a.name, many = own.length > 1, two = !ja ? def.lines : def.linesJa?.join('') === name ? def.linesJa : null;
      const pin = { ...def, level, name, many, lat, lon, region: def.region || a.region, at0: def.foot == null ? place(lat, lon) : off(lat, lon, REACH[level][def.id], def.foot), ring: circle(lat, lon, REACH[level][def.id]), own, x: 0, y: 0, on: 0, free: 1, face: 1, f: 0, open: false, o: -1, sig: [] };
      pin.g = node('g', within); pin.bed = node('path', pin.g, { class: 'sp-bed' }); pin.line = node('path', pin.g, { class: 'sp-line' }); pin.dot = node('path', pin.g, { class: 'sp-dot' });
      pin.head = headOf(pin, own[0], '', def.written ? '' : two ? two.join('\n') : name.split(',')[0], many ? T.many(name, own.length) : opens(own[0]), many ? T.photos(own.length) : 'expand', many ? own.length : 0);
      root.appendChild(pin.head.b); heads.set(pin.head.b, { pin, shot: many ? null : own[0] });
      pin.leaves = [];
      if (many) {
        pin.head.b.dataset.many = ''; pin.head.b.setAttribute('aria-expanded', 'false');
        const list2 = own.map(s => ({ s, p: s.spot ? place(...s.spot) : place(s.area.lat, s.area.lon) })).sort((p, q) => p.p.lon - q.p.lon || p.s.i - q.s.i);
        for (const { s, p } of list2) {
          const l = headOf({ side: def.side === 'b' ? 'b' : null }, s, 'sp-leaf', nameOf(s), opens(s), 'expand');
          Object.assign(l, { shot: s, p, top: s === own[0] }); l.b.hidden = true; if (l.top) l.b.style.zIndex = 1;
          root.appendChild(l.b); heads.set(l.b, { pin, shot: s, leaf: true }); pin.leaves.push(l);
        }
      }
      pin.head.b.hidden = true;
      levels[level].push(pin);
    }
  }
  const edges = SIDES.map(side => {
    const n = placed.filter(s => s.area.region === side.id).length, b = make('button', 'sp-edge', { type: 'button', tabindex: '-1', 'aria-hidden': 'true', 'data-cursor': 'turn' }), t = make('span', 'sp-name');
    write(t, T[side.id === 'us' ? 'us' : 'japan'], n); b.appendChild(t); b.hidden = true; root.appendChild(b);
    const g = node('g', svg);
    b.addEventListener('click', () => { fold(); bring(side.at[0], side.at[1]); });
    return { ...side, n, b, g, line: node('path', g, { class: 'sp-line' }), p: place(...side.at), k: 0, w: 0, o: -1, tx: '' };
  }).filter(s => s.n > 0);

  const w = new THREE.Vector3(), cv = new THREE.Vector3(), tq = [0, 0, 0, 0], at = { x: 0, y: 0, on: 0, face: 1 };
  function onBall(p) {
    w.copy(p.v).applyMatrix4(globe.earth.matrixWorld);
    globe.project(w, at); cv.copy(globe.camera.position).sub(w).normalize(); at.face = w.normalize().dot(cv); at.on = ease(0.18, 0.34, at.face);
    return at;
  }
  const spots = {
    orbit: onBall,
    japan: onBall,
    tokyo(p) {
      const L = globe.layout; city().spot(p.lon, p.lat, 20, tq);
      at.x = L.cx + tq[0] * L.r; at.y = L.cy - tq[1] * L.r; at.face = 1; at.on = tq[2] > 0 && tq[3] && Math.hypot(tq[0], tq[1]) < 0.985 ? 1 : 0;
      return at;
    },
  };
  function standing() {
    const lv = story.viewLevel(), k = 0.6 * Math.max(0.01, strength()), c = city();
    if (story.diving()) return null;
    if (lv === 'orbit') return globe.reveal() > 0.98 && globe.zoom() < 1.02 ? lv : null;
    if (lv === 'japan') return globe.zoom() > 4.9 ? lv : null;
    if (lv === 'tokyo') return c && c.fade() > k && c.stand() === 'bay' && !c.flying() ? lv : null;
    return null;
  }

  const S = { level: null, t: 0, fade: 1, strength: -1, fan: null, hover: null, focus: null, leaf: null, viewing: null, kept: false, title: '' };
  function bring(lat, lon) {
    if (still() && story.isFree()) { globe.turnTo(lat, lon, { cut: true }); redraw(); update(0); } else turnTo(lat, lon, 'pin');
  }
  function keep() {
    const on = S.level === 'orbit' && Boolean(S.fan || S.hover || S.focus || S.viewing);
    if (on === S.kept) return;
    S.kept = on;
    if (on && story.isFree() && !globe.turning()) { const p = globe.pose(); globe.turnTo(p.tilt / DEG, -90 - p.spin / DEG); }
    globe.hold(on);
    if (!on || story.takenOver()) story.hold(on);
    const pin = S.hover || S.focus, mark = pin && globe.marks.find(m => m.area === pin.id); globe.setHover(mark ? mark.id : null);
  }
  function load(h) { if (h.src) { h.img.style.backgroundImage = `url("${h.src}")`; h.src = null; } }
  function spread(pin, focusIn) {
    if (S.fan === pin) return;
    fold();
    S.fan = pin; pin.open = true; pin.f = Math.max(pin.f, 1e-3); pin.head.b.setAttribute('aria-expanded', 'true');
    for (const l of pin.leaves) { load(l); l.b.hidden = false; }
    title.textContent = pin.head.b.querySelector('.sp-name').textContent.replace('\n', ja ? '' : ' ');
    if (S.level === 'orbit' && pin.face < 0.8) bring(pin.lat, pin.lon);
    keep(); update(0);
    if (focusIn) pin.leaves[0].b.focus({ preventScroll: true });
  }
  function fold(focusBack = false) {
    const pin = S.fan;
    if (!pin) return;
    S.fan = null; pin.open = false; pin.head.b.setAttribute('aria-expanded', 'false');
    if (focusBack) { pin.head.b.style.visibility = ''; pin.head.b.focus({ preventScroll: true }); }
    keep(); update(0);
  }
  function view(shot, b) { S.viewing = b; keep(); dispatchEvent(new CustomEvent('gallery:open', { detail: { index: shot.i, from: b, media: b.querySelector('.sp-crop') } })); }
  addEventListener('gallery:closed', () => {
    const b = S.viewing; if (!b) return; S.viewing = null;
    if (!(b.isConnected && !b.hidden && !b.closest('[hidden]'))) document.querySelector('.scene-levels [aria-pressed="true"]')?.focus({ preventScroll: true });
    keep();
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'), h = heads.get(b);
    if (!h) return;
    if (h.shot) view(h.shot, b); else spread(h.pin, true);
  });
  const enter = (e, on) => { const h = heads.get(e.target.closest?.('button')); if (h && on) { S.hover = h.pin; S.leaf = h.leaf ? h : null; if (h.pin.many) h.pin.leaves.forEach(load); } else S.hover = S.leaf = null; keep(); };
  root.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') enter(e, true); });
  root.addEventListener('pointerout', e => { if (e.pointerType !== 'touch') enter(e, false); });
  root.addEventListener('focusin', e => {
    const h = heads.get(e.target);
    if (!h) return;
    if (h.pin.many) h.pin.leaves.forEach(load);
    if (!e.target.matches(':focus-visible')) return;
    S.focus = h.pin; S.leaf = h.leaf ? h : null;
    if (S.level === 'orbit' && h.pin.face < 0.72) bring(h.pin.lat, h.pin.lon);
    keep();
  });
  root.addEventListener('focusout', e => {
    S.focus = S.leaf = null;
    if (S.fan && !S.viewing && e.relatedTarget && heads.get(e.relatedTarget)?.pin !== S.fan) fold();
    keep();
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.fan) { e.stopPropagation(); fold(true); }
  });
  document.addEventListener('pointerdown', e => { if (S.fan && !S.viewing && heads.get(e.target.closest?.('button'))?.pin !== S.fan) fold(); }, { passive: true });

  let inst = null, instKey = '';
  function instrument(L) {
    const key = `${L.w}x${L.h}`;
    if (key !== instKey) { instKey = key; const e = [document.querySelector('.scene-instrument'), document.querySelector('.scene-levels')].map(x => x?.getBoundingClientRect()).find(r => r && r.width > 0); inst = e || null; for (const s of edges) s.w = 0; }
    return inst;
  }
  function put(h, x, y, o, off) {
    const d = globalThis.devicePixelRatio || 1; x = Math.round(x * d) / d; y = Math.round(y * d) / d;
    if (x !== h.x || y !== h.y) { h.x = x; h.y = y; h.b.style.transform = `translate(${x}px, ${y}px)`; }
    o = Math.round(o * 100) / 100;
    if (o !== h.o) { h.o = o; h.b.style.opacity = o; }
    if (off !== h.off) { h.off = off; if (off) h.b.dataset.off = ''; else delete h.b.dataset.off; }
  }
  const f1 = v => v.toFixed(1);
  function edgeOf(pts, cx, cy, x, y) {
    const dx = x - cx, dy = y - cy; let t = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-6) continue;
      const u = ((a[0] - cx) * ey - (a[1] - cy) * ex) / den, v = ((a[0] - cx) * dy - (a[1] - cy) * dx) / den;
      if (u > 0 && v >= 0 && v <= 1) t = Math.max(t, u);
    }
    return Math.min(t, 0.9);
  }
  function nameBox(l) {
    if (l.nb === undefined && !l.b.hidden) { const a = l.b.getBoundingClientRect(), r = l.b.querySelector('.sp-name').getBoundingClientRect(), x = a.left + a.width / 2, y = a.top + a.height / 2; l.nb = r.width > 0 && [r.left - x, r.top - y, r.right - x, r.bottom - y]; }
    return l.nb;
  }
  let said = [], saidAt = '';
  function onWords(l, x, y, air) {
    const h = S.size / 2, n = nameBox(l), on = (b, x0, y0, x1, y1) => b[0] < x1 + air && b[2] > x0 - air && b[1] - scrollY < y1 + air && b[3] - scrollY > y0 - air;
    return said.some(b => on(b, x - h, y - h, x + h, y + h) || (n && on(b, x + n[0], y + n[1], x + n[2], y + n[3])));
  }
  function show(level) {
    if (S.level) for (const p of levels[S.level]) { p.head.b.hidden = true; p.g.style.display = 'none'; for (const l of p.leaves) l.b.hidden = true; p.f = 0; }
    if (S.fan) { S.fan.open = false; S.fan.head.b.setAttribute('aria-expanded', 'false'); S.fan = null; }
    S.level = level; S.t = 0; S.fade = 1; saidAt = ''; S.hover = S.leaf = null; root.dataset.level = level || '';
    if (level) for (const p of levels[level]) { p.head.b.hidden = false; p.g.style.display = ''; }
    keep();
  }
  function update(dt) {
    if (!root.isConnected) { const g = document.querySelector('.scene-levels'); if (!g) return; g.after(root); }
    const L = globe.layout, C = comp(), phone = Boolean(C.phone), small = C.r < SMALL, now = still(), k = strength(), sk = k > 0.5 && L.r >= LEAST.orbit ? Math.round(Math.min(1, (k - 0.5) * 2) * 100) / 100 : 0;
    if (sk !== S.strength) { S.strength = sk; root.style.opacity = sk < 1 ? String(sk) : ''; root.hidden = sk === 0; }
    const s = scaleOf(L.r, C.r), size = sizeOf(s, C.r);
    if (size !== S.size || small !== S.small) { S.size = size; S.small = small; root.toggleAttribute('data-small', small); root.style.setProperty('--sp-size', `${size}px`); root.style.setProperty('--sp-hit', `${Math.max(44, size)}px`);
      for (const l of Object.values(levels)) for (const p of l) { p.head.b.dataset.side = (small && p.phone.side) || p.side || 't'; for (const h of [p.head, ...p.leaves]) h.nb = undefined; } }
    const lv = sk > 0 ? standing() : null, want = lv && L.r >= LEAST[lv] ? lv : null;
    if (want !== S.level) { S.fade = now || !S.level ? 0 : S.fade - dt / OUT_S; if (S.fade <= 0) show(want); } else if (S.fade < 1) S.fade = Math.min(1, S.fade + dt / OUT_S);
    S.t = now ? 99 : S.t + dt;
    if (!S.level) { for (const s of edges) if (!s.b.hidden) { s.b.hidden = true; s.g.style.display = 'none'; s.k = 0; } return; }
    const spot = spots[S.level], pitch = Math.max(44, size) + (small ? 4 : 8);
    if (L.cx !== S.cx || L.cy !== S.cy || L.r !== S.r) { S.cx = L.cx; S.cy = L.cy; S.r = L.r; lens.setAttribute('cx', L.cx); lens.setAttribute('cy', L.cy); lens.setAttribute('r', L.r); }
    { const key = `${L.w}x${L.h}`; if (key !== saidAt) { saidAt = key; said = words().filter(b => b[2] > L.cx - L.r); } }
    let fanK = 0, titleAt = ['', 0];
    for (const p of levels[S.level]) { p.f = now ? Number(p.open) : Math.min(1, Math.max(0, p.f + (p.open ? dt : -dt * 1.5) / SPREAD_S)); fanK = Math.max(fanK, p.f); }
    levels[S.level].forEach((p, i) => {
      const a = spot(p.at0); p.x = a.x; p.y = a.y; p.on = a.on; p.face = a.face;
      const grow = ease(0, 0.7, (S.t - i * STEP_S) / IN_S), seen = ease(0.45, 1, (S.t - i * STEP_S) / IN_S), e = ease(0, 1, p.f), D = setOf(p, C.r), off0 = D.at;
      const [hx, hy] = inside(L, p.x + off0[0] * s, p.y + off0[1] * s, D.beside ? -99 : size * 0.62);
      const free = !said.length || p.f > 0 || S.focus === p || !onWords(p.head, hx, hy, p.free < 0.5 ? 10 : 2); p.free = now ? Number(free) : Math.min(1, Math.max(0, p.free + (free ? dt : -dt) / OUT_S));
      const back = p.open || p.f > 0 ? 1 : 1 - ease(0, 0.7, fanK), o = p.on * p.free * S.fade * back, off = o < 0.5, gone = S.level !== 'orbit' && p.free < 0.5;
      p.g.style.display = o > 0.01 ? '' : 'none'; if (p.head.b.hidden !== gone) p.head.b.hidden = gone;
      if (o > 0.01) load(p.head);
      put(p.head, hx, hy, p.f > 0 ? 0 : o * seen, off || p.f > 0);
      const vis = p.f > 0 ? 'hidden' : ''; if (p.head.vis !== vis) { p.head.vis = vis; p.head.b.style.visibility = vis; }
      if (o <= 0.01) { if (p.f > 0) for (const l of p.leaves) put(l, hx, hy, 0, true); return; }
      const go = Math.round(o * 100) / 100; if (go !== p.o) { p.o = go; p.g.style.opacity = go; }
      const sig = [p.x, p.y, hx, hy, grow, L.r], still0 = p.f <= 0 && sig.every((v, j) => Math.abs(v - p.sig[j]) < 0.03);
      if (still0) return;
      p.sig = p.f > 0 ? [] : sig;
      const ring = p.ring.map(c => { const r = spot(c); return [r.x, r.y]; }), start = (x, y) => (p.foot == null ? edgeOf(ring, p.x, p.y, x, y) : 0);
      const stem = (x, y, x1, y1, t0, t1) => `M${f1(mix(x, x1, t0))} ${f1(mix(y, y1, t0))}L${f1(mix(x, x1, t1))} ${f1(mix(y, y1, t1))}`;
      let d = `M${ring.map(r => `${f1(r[0])} ${f1(r[1])}`).join('L')}Z`, dots = '';
      if (p.f <= 0) d += stem(p.x, p.y, hx, hy, start(hx, hy), Math.max(0.02, grow));
      else {
        const n = p.leaves.length, cols = small && n > 3 ? 3 : n, rows = Math.ceil(n / cols), [mx, my] = D.spread || [0, 0], up = p.side !== 'b';
        const row = p.leaves.map((_, j) => { const u = (j % cols) - (cols - 1) / 2, bow = rows > 1 || p.comb ? 0 : u * u * (n > 3 ? 4.2 : 6) * (up ? 1 : -1); return [p.x + (off0[0] + mx) * s + u * pitch, p.y + (off0[1] + my) * s + bow + (Math.floor(j / cols) - (rows - 1)) * pitch]; });
        for (let turn = 0; turn < 3; turn++) {
          let wx = 0, wy = 0; for (const [x, y] of row) { const [ix, iy] = inside(L, x, y, size * 0.62); if (Math.hypot(ix - x, iy - y) > Math.hypot(wx, wy)) { wx = ix - x; wy = iy - y; } }
          if (!wx && !wy) break; for (const r of row) { r[0] += wx; r[1] += wy; }
        }
        p.leaves.forEach((l, j) => {
          const [fx, fy] = row[j], x = mix(hx, fx, e), y = mix(hy, fy, e);
          put(l, x, y, S.fade * p.on * (l.top ? 1 : ease(0, 0.35, p.f)), !p.open);
          const g = spot(l.p), gx = g.x, gy = g.y, same = !l.shot.spot && Math.hypot(gx - p.x, gy - p.y) < 1;
          if (!p.comb) d += stem(gx, gy, x, y, same ? start(x, y) : 0, 1);
          if (!same) dots += `M${f1(gx - 1.6)} ${f1(gy)}a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0`;
        });
        if (p.comb) {
          const at0 = start(hx, hy), over = hy < p.y ? 1 : -1, ys = p.leaves.map(l => l.y * over), foot = over * (Math.max(...ys) + size / 2), bar = foot + over * 9 * e, xs = p.leaves.map(l => l.x), t = Math.max(at0, (bar - p.y) / (hy - p.y));
          d += `${stem(p.x, p.y, hx, hy, at0, t)}M${f1(Math.min(...xs))} ${f1(bar)}H${f1(Math.max(...xs))}${xs.map(x => `M${f1(x)} ${f1(bar)}V${f1(foot)}`).join('')}`;
        }
        const tx = (row[0][0] + row[cols - 1][0]) / 2, ty = up ? Math.min(...row.map(r => r[1])) - size / 2 - 19 : Math.max(...row.map(r => r[1])) + size / 2 + 7;
        titleAt = [`translate(${Math.round(tx)}px, ${Math.round(ty)}px) translateX(-50%)`, S.leaf && p.open ? 0 : Math.round(ease(0.5, 1, p.f) * S.fade * p.on * 100) / 100];
      }
      p.bed.setAttribute('d', d); p.line.setAttribute('d', d); p.dot.setAttribute('d', dots || 'M0 0');
    });
    for (const p of levels[S.level]) if (!p.open && p.f <= 0 && p.leaves.length && !p.leaves[0].b.hidden) for (const l of p.leaves) l.b.hidden = true;
    if (titleAt.join() !== S.title) { S.title = titleAt.join(); title.style.transform = titleAt[0]; title.style.opacity = titleAt[1]; }
    for (const e of edges) {
      const gone = S.level === 'orbit' && !fanK && levels.orbit.filter(p => p.region === e.id).every(p => p.on < 0.35);
      e.k = now ? Number(gone) : Math.min(1, Math.max(0, e.k + (gone ? dt : -dt * 2) / 0.5));
      const o = Math.round(e.k * S.fade * ease(0.3, 1, S.t / IN_S) * 100) / 100, on = o > 0.01;
      if (e.b.hidden === on) { e.b.hidden = !on; e.g.style.display = on ? '' : 'none'; }
      if (!on) continue;
      w.copy(e.p.v).applyMatrix4(globe.earth.matrixWorld);
      const l0 = Math.hypot(w.x, w.y) || 1, vy = -w.y / l0 - 0.5, l = Math.hypot(w.x / l0, vy) || 1, ux = w.x / l0 / l, uy = vy / l, x = L.cx + ux * L.r, y = L.cy + uy * L.r;
      if (!e.w) e.w = e.b.offsetWidth;
      const I = instrument(L), right = ux >= 0, out = 10, bx = right ? x + out : x - out - e.w, by = Math.max(phone ? 88 : 0, y + uy * 12);
      const free = right ? bx + e.w < L.w - 8 && !(I && bx + e.w > I.left - 4 && by + 22 > I.top && by - 22 < I.bottom) : bx > (phone ? 8 : L.cx - L.r);
      const px = free ? bx : right ? x - out - e.w : x + out, dir = free === right ? 1 : -1;
      const tx = `translate(${Math.round(px)}px, ${Math.round(by)}px)`;
      if (tx !== e.tx) { e.tx = tx; e.b.style.transform = tx; }
      const d = `M${f1(x - ux * 9)} ${f1(y - uy * 9)}L${f1(x + dir * (out + 8))} ${f1(by)}`; if (d !== e.d) { e.d = d; e.line.setAttribute('d', d); }
      if (o !== e.o) { e.o = o; e.b.style.opacity = o; e.g.style.opacity = o; }
    }
  }

  function boxes() {
    if (!S.level) return []; const h = S.size / 2, out = [];
    for (const p of levels[S.level]) for (const l of p.f > 0 ? p.leaves : [p.head]) {
      if (!(l.o > 0.3)) continue; out.push([l.x - h, l.y - h, l.x + h, l.y + h]);
      if (p.f > 0) continue; const n = nameBox(l); if (n) out.push([l.x + n[0], l.y + n[1], l.x + n[2], l.y + n[3]]);
    }
    return out;
  }
  function names(put) { if (S.level !== 'japan') return; for (const p of levels.japan) { const l = p.head, n = !(p.f > 0) && l.o > 0.01 && nameBox(l); if (n) put(l.x + n[0], l.y + n[1], l.x + n[2], l.y + n[3], +l.o); } }
  const box = b => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  return {
    update, root, boxes, names,
    debug: () => ({
      level: S.level, fade: +S.fade.toFixed(2), t: +S.t.toFixed(2), fan: S.fan?.id ?? null, viewing: Boolean(S.viewing), kept: S.kept, placed: placed.length, unplaced: shots.filter(x => !x.area).map(x => `${x.i + 1} ${x.caption}`),
      pins: S.level ? levels[S.level].map(p => ({ id: p.id, photos: p.own.map(x => x.i + 1), on: +p.on.toFixed(2), place: [Math.round(p.x), Math.round(p.y)], head: box(p.head.b), name: box(p.head.b.querySelector('.sp-name')), leaves: p.open ? p.leaves.map(l => [l.shot.i + 1, ...box(l.b)]) : [] })) : [],
      edges: edges.filter(e => !e.b.hidden).map(e => ({ id: e.id, box: box(e.b) })),
    }),
  };
}
