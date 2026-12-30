import { by, c } from './japan-hand-kit.mjs?v=1';

const HANGA = `
  vec3 tones(vec3 plain, vec3 a, vec3 b, vec3 d, vec3 e, vec3 g, vec3 k, float a1, float a2, float hill, float hi){ return mix(plain, mix(mix(mix(d, b, a1), a, a2), mix(mix(k, g, a1), e, a2), hi), hill); }
  vec3 handAt(Facts F){
    float shore = ss(0.015, 0.50, clamp(0.40 * F.n0 + 0.35 * F.n1 + 0.25 * F.n2, 0.0, 1.0) * (1.0 - F.land));
    /* the sea: wiped from the shore outward, and across the map by the hour's own gradation */
    vec3 noon = mix(mix(${c('#205a86')}, ${c('#4a97b0')}, ss(0.0, 0.5, shore)), ${c('#c3e2d2')}, ss(0.45, 1.0, shore)); noon = mix(noon, ${c('#174a78')}, ss(1500.0, 6500.0, F.z) * 0.45);
    vec3 dusk = mix(${c('#1d2a55')}, ${c('#454a86')}, ss(-0.12, -0.03, F.sg)); dusk = mix(dusk, ${c('#a5688f')}, ss(-0.03, 0.05, F.sg)); dusk = mix(dusk, ${c('#e59a7d')}, ss(0.05, 0.13, F.sg)); dusk = mix(dusk, ${c('#f3c79a')}, ss(0.13, 0.24, F.sg)); dusk = mix(dusk, ${c('#f7dcb8')}, 0.55 * shore);
    vec3 dark = mix(mix(${c('#0b1836')}, ${c('#162c57')}, ss(0.0, 0.5, shore)), ${c('#31558a')}, ss(0.4, 1.0, shore)), sea = mix(mix(dusk, noon, F.day), dark, F.night);
    float wood = vn2(vec2(F.p.x * 0.018 + 3.0 * vn2(F.p * vec2(0.01, 0.05)), F.p.y * 0.62)) * 0.6 + vn2(vec2(F.p.x * 0.05, F.p.y * 1.5 + 9.0)) * 0.4; sea *= 1.0 + 0.15 * (wood - 0.5);   // the grain of the block
    /* the sun in the water: short strokes left white */
    float gi = pow(clamp((F.nh - 0.985) / 0.015, 0.0, 1.0), 1.5) * (1.0 - F.night), cy = floor(F.p.y / 3.1), sx = (F.p.x + h2(vec2(cy, 3.0 + cy)) * 11.0) / 11.0, rr = h2(vec2(floor(sx), cy)), u = fract(sx), v = fract(F.p.y / 3.1);
    sea = mix(sea, ${c('#fdf3dc')}, step(rr, gi * 0.75) * ss(0.05, 0.2, u) * (1.0 - ss(0.35 + 0.55 * rr, 0.5 + 0.5 * rr, u)) * (1.0 - ss(0.18, 0.30, abs(v - 0.5))) * step(0.0001, gi) * 0.9);
    /* the land: flat tones by the light on its masses */
    float n = vn2(F.p * 0.2), hill = ss(35.0, 230.0, F.h + 60.0 * (vn2(F.p * 0.3) - 0.5)), hi = ss(420.0, 1150.0, F.h + 120.0 * (n - 0.5)), a1 = ss(-0.16, -0.10, F.q), a2 = ss(0.10, 0.17, F.q);
    vec3 land = mix(mix(tones(${c('#d59a78')}, ${c('#f2ab6e')}, ${c('#a5636a')}, ${c('#4a406f')}, ${c('#ffc48f')}, ${c('#b77a7a')}, ${c('#5a4f86')}, a1, a2, hill, hi), tones(${c('#e2cd95')}, ${c('#a9bd8c')}, ${c('#6f9a7b')}, ${c('#37675f')}, ${c('#d4c1a0')}, ${c('#93907f')}, ${c('#56606f')}, a1, a2, hill, hi), F.day),
      tones(${c('#1c2f52')}, ${c('#29446c')}, ${c('#1b2f52')}, ${c('#0f1c3a')}, ${c('#3f5b85')}, ${c('#263c62')}, ${c('#152444')}, a1, a2, hill, hi), F.night);
    land = mix(land, ${by('#bcb795', '#c98a74', '#14223f')}, (1.0 - F.own) * 0.55);
    float sn = ss(0.25, 0.55, F.snow) * mix(0.55, 1.0, F.own); vec3 white = mix(mix(mix(${c('#8088bb')}, ${c('#ffd7b4')}, ss(-0.10, 0.06, F.q)), mix(${c('#a9c3da')}, ${c('#fdf8ec')}, ss(-0.12, 0.02, F.q)), F.day), mix(${c('#3d5a88')}, ${c('#93adcc')}, ss(-0.10, 0.08, F.q)), F.night); land = mix(land, white, sn);
    vec3 col = mix(sea, land, F.land);
    float ev = max(F.night, 0.55 * F.dusk * ss(0.12, 0.0, F.sg)); col = mix(col, ${c('#c9702c')}, clamp(F.glow * 1.1, 0.0, 0.55) * ev); col = mix(col, mix(${c('#ffb84d')}, ${c('#ffefb8')}, n), windowsAt(F, 2.0, 0.92, 0.36) * ev);
    /* the key block: the coast's line, a little uneven, the ridges; and paper left between two blocks */
    float wob = 0.85 + 0.55 * vn2(F.p * 0.16); vec3 key = ${by('#1d2c44', '#2a2348', '#060c1c')}; col = mix(col, key, (1.0 - ss(0.16 * wob, 0.62 * wob, abs(F.sd - 0.10))) * mix(0.42, 0.92, F.own));
    col = mix(col, key, ss(26.0, 70.0, F.rid) * F.land * hill * 0.42 * mix(0.4, 1.0, F.own) * (1.0 - 0.6 * sn));
    col = mix(col, ${c('#f6ead0')}, (1.0 - ss(0.15, 0.6, abs(F.sd + 1.05))) * ss(0.4, 0.7, vn2(F.p * 0.07 + 5.0)) * 0.45 * (1.0 - 0.75 * F.night));
    col = mix(col, ${by('#173f66', '#3a3263', '#050b1e')}, ss(0.62, 1.0, F.r) * (0.62 + 0.38 * ss(-0.4, 0.9, (gl_FragCoord.y - uLens.y) / uLens.z)) * 0.80);   // wiped darker round the ball, deepest above
    col = snowOver(fujiOver(col, F, ${by('#3f6f9c', '#c2563c', '#1d3763')}, ${by('#86aeb6', '#e09a72', '#33547f')}, ${by('#fdf8ec', '#ffdcc0', '#a4bcd9')}, key), F, ${by('#ffffff', '#fff1e2', '#d5e2f2')}, 1.0);
    return col * (1.0 + 0.085 * grainOf(F.p));
  }
`;

const GOLD = `
  /** Leaf laid in squares, each a little different, brighter where two lie over each other. */
  vec3 leafAt(Facts F){
    vec2 g = (F.p + vec2(0.0, 7.0)) / 25.0, e = abs(fract(g) - 0.5); float seam = ss(0.455, 0.485, max(e.x, e.y)), x = clamp(0.52 + 0.20 * (F.p.y * 0.9 - F.p.x * 0.4) / 279.0 + 0.16 * (h2(floor(g)) - 0.5) + 0.10 * (vn2(F.p * 0.6) - 0.5) - 0.16 * ss(0.62, 0.9, vn2(F.p * 0.12)), 0.0, 1.0);
    vec3 b = mix(${c('#8a6428')}, ${c('#c0913f')}, ss(0.0, 0.35, x)); b = mix(b, ${c('#e0b95f')}, ss(0.35, 0.6, x)); b = mix(b, ${c('#f6dd92')}, ss(0.6, 0.85, x)); b = mix(b, ${c('#fff0b8')}, ss(0.85, 1.0, x)); b = mix(b, ${c('#f4d98c')}, seam * 0.45);
    return mix(mix(b * vec3(1.03, 0.80, 0.60), b, F.day), pow(b, vec3(1.25)) * vec3(0.40, 0.34, 0.27), F.night);
  }
  float bar(vec2 p, vec4 b, float d){ float k = 9.0, e = length(vec2(max(max(b.x - p.x, p.x - b.y), 0.0), p.y - b.z)) - b.w, t = clamp(0.5 + 0.5 * (d - e) / k, 0.0, 1.0); return mix(d, e, t) - k * t * (1.0 - t); }
  /** The clouds: long bars with round ends, their distance in map px of a ring of 279 (under 0 inside). uPart: how far they have drawn aside. */
  float cloudsAt(vec2 p){
    float d = 1e3; vec2 a = p + vec2(uPart, 0.0), b = p - vec2(uPart, 0.0);
    d = bar(a, vec4(-430.0, -122.0, 203.0, 24.0), d); d = bar(a, vec4(-430.0, -66.0, 240.0, 30.0), d); d = bar(a, vec4(-430.0, -186.0, 170.0, 15.0), d); d = bar(a, vec4(-430.0, -206.0, -196.0, 17.0), d); d = bar(a, vec4(-430.0, -138.0, -236.0, 24.0), d);
    d = bar(b, vec4(112.0, 430.0, -196.0, 24.0), d); d = bar(b, vec4(46.0, 430.0, -236.0, 30.0), d); d = bar(b, vec4(172.0, 430.0, -160.0, 15.0), d); d = bar(b, vec4(226.0, 430.0, -128.0, 9.0), d); d = bar(b, vec4(206.0, 430.0, 214.0, 13.0), d); d = bar(b, vec4(150.0, 430.0, 246.0, 20.0), d);
    return d;
  }
  /** Scales of waves, wrapped on the ball: how far to the nearest line, map px. */
  float scalesAt(Facts F){
    float s = 15.0, k = asin(min(F.r, 0.9995)) / max(F.r, 1e-4) / 1.15; vec2 p = F.p * k; float row = floor(p.y / (s * 0.5));
    for (int j = -2; j < 2; j++) { float n = row + float(j), x = fract(p.x / s - 0.5 * mod(n, 2.0) + 0.5) - 0.5, d = length(vec2(x * s, p.y - n * s * 0.5)); if (d < s * 0.5) return min(min(abs(d - s * 0.47), abs(d - s * 0.33)), abs(d - s * 0.19)); }
    return 9.0;
  }
  vec3 mineral(vec3 plain, vec3 a, vec3 b, vec3 d, vec3 top, float a1, float a2, float hill, float hi){ return mix(plain, mix(mix(mix(d, b, a1), a, a2), top, hi * 0.75), hill); }
  vec3 handAt(Facts F){
    vec3 G = leafAt(F), dusk = mix(${c('#1a2350')}, ${c('#3a3a72')}, ss(-0.1, 0.0, F.sg)); dusk = mix(dusk, ${c('#6a4672')}, ss(0.0, 0.1, F.sg)); dusk = mix(dusk, ${c('#8a5668')}, ss(0.1, 0.22, F.sg));
    vec3 sea = mix(mix(dusk, ${c('#1b4a80')}, F.day), ${c('#091430')}, F.night) * (1.0 + 0.16 * (vn2(F.p * 0.05) - 0.5));
    sea = mix(sea, ${by('#8fb6d6', '#d9a673', '#4a6694')}, (1.0 - ss(0.25, 0.85, scalesAt(F))) * (0.10 + 0.34 * ss(0.30, 0.62, vn2(F.p * 0.012 + 2.0)) + 0.18 * ss(0.05, 0.8, F.n1)));
    float a1 = ss(-0.15, -0.08, F.q), a2 = ss(0.10, 0.18, F.q), hill = ss(40.0, 260.0, F.h), hi = ss(600.0, 1400.0, F.h);
    vec3 land = mix(mix(mineral(${c('#b98a56')}, ${c('#7f8a5a')}, ${c('#55614f')}, ${c('#2b3442')}, ${c('#e9bf8e')}, a1, a2, hill, hi), mineral(${c('#cdb67c')}, ${c('#6fa07c')}, ${c('#3f7a63')}, ${c('#1d4a47')}, ${c('#efe3c2')}, a1, a2, hill, hi), F.day), mineral(${c('#15223a')}, ${c('#1d3a44')}, ${c('#142b38')}, ${c('#0b1826')}, ${c('#33506a')}, a1, a2, hill, hi), F.night);
    land = mix(land, G * 1.05, step(0.93, h2(floor(F.p * 1.05))) * a2 * hill * 0.8);   // gold dust on the lit slopes
    land = mix(land, G * (0.70 + 0.16 * a2 - 0.20 * (1.0 - a1)), (1.0 - F.own) * 0.93); land = mix(land, ${by('#f4ecd6', '#d8a98c', '#5f7896')} * (0.86 + 0.14 * a1), ss(0.3, 0.6, F.snow) * F.own * 0.9);
    vec3 col = mix(sea, land, F.land); float ev = max(F.night, 0.6 * F.dusk * ss(0.12, 0.0, F.sg));
    col = mix(col, ${c('#b9742c')}, clamp(F.glow, 0.0, 0.5) * ev); col = mix(col, mix(${c('#f2b545')}, ${c('#ffeeb0')}, h2(floor(F.p / 2.4) + 9.0)), windowsAt(F, 2.4, 0.9, 0.39) * ev);   // the towns: cut squares of leaf
    float wob = 0.8 + 0.7 * vn2(F.p * 0.13); col = mix(col, ${by('#1a1420', '#1a1420', '#0a0a14')}, (1.0 - ss(0.18 * wob, 0.68 * wob, abs(F.sd - 0.1))) * mix(0.6, 0.92, F.own)); col = mix(col, ${by('#f2d486', '#ffcf86', '#d9a548')}, (1.0 - ss(0.12, 0.55, abs(F.sd + 1.25))) * mix(0.25, 0.95, F.own));
    col = mix(col, ${c('#15161f')}, ss(30.0, 80.0, F.rid) * F.land * hill * 0.5 * F.own); col *= 1.0 - 0.55 * ss(0.60, 1.0, F.r);
    col = snowOver(fujiOver(col, F, ${by('#2f6a68', '#8c4a3c', '#14303c')}, ${by('#7fae8c', '#c98a5e', '#24485a')}, ${by('#fbf6e8', '#ffe2c0', '#b9c6d4')}, ${c('#14121c')}), F, ${by('#fffaf0', '#ffe9cf', '#cfd9e6')}, 1.0);
    /* the clouds, a sprinkle of leaf at their edge, the line pressed inside it, their shadow on the sea */
    float R = 279.0 / (uLens.z / (uDpr * uK)), d = cloudsAt(F.p * R) / R, body = 1.0 - ss(-0.5, 0.5, d); col *= 1.0 - (1.0 - ss(0.0, 9.0, d)) * 0.45;
    col = mix(col, G * 1.12, clamp(step(0.965, h2(floor(F.p / 1.7) + 3.0)) * exp(-max(d, 0.0) / 22.0) * step(0.0, d) * 1.3, 0.0, 1.0));
    vec3 g = mix(G, ${c('#fff2c4')} * (1.0 - 0.55 * F.night), (1.0 - ss(0.35, 1.0, abs(d + 3.2))) * 0.55); g = mix(g, ${c('#5a3d14')}, (1.0 - ss(0.3, 0.9, abs(d + 0.4))) * 0.55); col = mix(col, g * (1.0 - 0.35 * ss(0.75, 1.0, F.r)), body);
    return col * (1.0 + 0.05 * grainOf(F.p));
  }
`;

const CLOTH = `
  vec3 handAt(Facts F){
    vec3 sea = ${by('#2b6a96', '#574b7e', '#12213f')}, cloth = ${by('#f3e9d2', '#f6dcb9', '#a9bdd6')}, land = ${by('#efc257', '#ef9d55', '#2c4a70')}; float paste = 0.0, h = F.broad, g = max(fwidth(h), 0.8) * 1.0;
    /* the steps of height: each a dye of its own, and the line the paste leaves between two */
    if (h > 260.0) land = ${by('#9bb653', '#c0675a', '#233f63')}; if (h > 720.0) land = ${by('#4b8a5c', '#7a4166', '#1a3154')}; if (h > 1350.0) land = ${by('#b9543a', '#432f5e', '#122443')};
    paste = max(max(1.0 - ss(0.35 * uDpr, 0.85 * uDpr, abs(h - 260.0) / g), 1.0 - ss(0.35 * uDpr, 0.85 * uDpr, abs(h - 720.0) / g)), 1.0 - ss(0.35 * uDpr, 0.85 * uDpr, abs(h - 1350.0) / g));
    land = mix(land, cloth, ss(0.3, 0.5, abs(fract((F.p.x * 0.6 + F.p.y) / 4.4) - 0.5)) * step(1350.0, h) * 0.75); land = mix(land, ${by('#b7b190', '#a67f78', '#1a2a46')}, 1.0 - F.own);
    float sn = ss(0.45, 0.6, F.snow) * F.own, row = floor(F.p.y / 4.5); land = mix(land, cloth, sn * (0.80 + 0.20 * (1.0 - ss(0.24, 0.34, length(vec2(fract(F.p.x / 5.2 + 0.5 * mod(row, 2.0)) - 0.5, (fract(F.p.y / 4.5) - 0.5) * 0.87))))));
    vec3 col = mix(sea, land, F.land);
    /* the sea: a cut motif of waves, and lines that follow the shore */
    float wr = floor(F.p.y / 11.0), wx = (F.p.x + wr * 7.0) / 22.0, ux = fract(wx), wv = abs(fract(F.p.y / 11.0) - 0.5 - 0.16 * cos(ux * 6.2832)), mot = (1.0 - ss(0.045, 0.10, wv)) * ss(0.08, 0.16, ux) * (1.0 - ss(0.70, 0.80, ux)) * step(0.45, h2(vec2(floor(wx), wr))) * (1.0 - ss(0.02, 0.10, F.n2));
    col = mix(col, cloth, mot * (1.0 - F.land) * 0.40); float ns = 0.5 * (F.n0 + F.n1), ln = 0.0; vec3 lv[5] = vec3[5](vec3(0.40, 1.0, 0.030), vec3(0.27, 0.9, 0.022), vec3(0.17, 0.8, 0.016), vec3(0.095, 0.65, 0.010), vec3(0.045, 0.5, 0.006));
    for (int i = 0; i < 5; i++) ln = max(ln, lv[i].y * (1.0 - ss(0.35, 1.0, abs(ns - lv[i].x) / lv[i].z))); col = mix(col, cloth, ln * (1.0 - F.land) * 0.80 * ss(0.10, 0.22, vn2(F.p * 0.09)) * mix(0.45, 1.0, F.own));
    col = mix(col, cloth, 1.0 - ss(0.42, 0.85, abs(F.sd))); col = mix(col, cloth, paste * F.land * F.own * (1.0 - sn));
    /* the towns by night: discs of yellow dye */
    vec2 q = F.p / 5.2, i = floor(q); float e = length(fract(q) - 0.5), on = step(h2(i + vec2(3.0, 8.0)), min(F.glow * 2.4, 0.95) * ss(0.03, 0.12, F.glow)) * ss(0.35, 0.65, F.land) * max(F.night, 0.7 * F.dusk * ss(0.12, 0.0, F.sg)); col = mix(col, ${by('#12213f', '#432f5e', '#0c1730')}, on * (1.0 - ss(0.40, 0.48, e))); col = mix(col, ${c('#ffcc55')}, on * (1.0 - ss(0.24, 0.32, e)));
    col = snowOver(fujiOver(col, F, ${by('#2f5f8f', '#7a3f5f', '#1c3a63')}, ${by('#7fa9c4', '#d58a62', '#2f5480')}, cloth, cloth), F, cloth, 1.0); col *= 1.0 - 0.42 * ss(0.72, 1.0, F.r); return col * (1.0 + 0.0125 * (cos(F.p.x * 4.4) + cos(F.p.y * 4.4)) + 0.07 * grainOf(F.p));
  }
`;
const SLIPS = {
  hanga: { paper: [['#f3e8cd', '#1d2c44'], ['#f8dcbb', '#2a2348'], ['#a9b8cf', '#0b1530']], tokyo: [['#c8402f', '#fdf3dc'], ['#cf4a33', '#fff0dc'], ['#a93a30', '#f0e6d6']], frame: '1px solid rgba(24, 34, 58, .75)', shadow: '1px 1px 0 rgba(10, 18, 40, .28)' },
  gold: { paper: [['#ecd394', '#17131c'], ['#eebf7c', '#1a1218'], ['#a5854a', '#0c0a12']], tokyo: [['#b8322a', '#f8e6b4'], ['#bd3a2a', '#fce0a8'], ['#93302a', '#ecd08a']], frame: '1px solid rgba(40, 24, 10, .7)', shadow: 'inset 0 0 0 1px rgba(255, 244, 205, .5)' },
  cloth: { paper: [['#f3e9d2', '#24527a'], ['#f6dcb9', '#4b3f70'], ['#9db1cb', '#101d38']], tokyo: [['#c2402f', '#f8eedb'], ['#c4482f', '#fdeeda'], ['#a83e34', '#eadfce']], frame: 'none', shadow: 'none', cut: 'polygon(3% 12%, 30% 0, 71% 6%, 98% 2%, 100% 52%, 96% 97%, 62% 100%, 28% 94%, 2% 100%, 0 47%)' },
};
const STAMP = `<svg viewBox="0 0 20 34" width="17" height="29" aria-hidden="true"><path d="M2.2.6 17.6.4Q19.7.5 19.6 2.6L19.4 31.6Q19.3 33.6 17.3 33.5L2.4 33.6Q.5 33.5.5 31.4L.4 2.4Q.5.6 2.2.6Z" fill="currentColor"/><g fill="none" stroke="var(--cut, #fdf3dc)" stroke-width="1.35" stroke-linecap="square"><path d="M10 2.9V15.9M3.6 5.1H16.4M5.4 7.6H14.6V12H5.4ZM5.4 9.8H14.6M9.2 12.3 4.2 15.6M10.8 12.3 15.8 15.6"/><path d="M10 18.2V20.2M3.4 20.7H16.6M6 23.1H14V26.5H6ZM10 26.6V31.2M6.6 28.1 4.6 30.8M13.4 28.1 15.4 30.8"/></g></svg>`;
const TUBE = STAMP.replace('fill="currentColor"', 'fill="none" stroke="currentColor" stroke-width="1"').replace('stroke="var(--cut, #fdf3dc)"', 'stroke="var(--cut, #fff)"').replace('stroke-linecap="square"', 'stroke-linecap="round"');
export const SEALS = { stamp: STAMP, tube: TUBE };
export const ROUND1 = { hanga: { glsl: HANGA, slips: SLIPS.hanga }, gold: { glsl: GOLD, slips: SLIPS.gold }, cloth: { glsl: CLOTH, slips: SLIPS.cloth } };
