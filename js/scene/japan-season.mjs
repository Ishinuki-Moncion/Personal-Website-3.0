import { seaSide, seasonAt } from './season.mjs?v=1';

export const TABLE = { south: 24, north: 52, w: 64, high: 4200, h: 32 };
const byte = v => Math.round(255 * Math.min(1, Math.max(0, v)));
export function seasonTable(ms, out = new Uint8Array(TABLE.w * TABLE.h * 2 * 4)) {
  let o = 0;
  for (let side = 0; side < 2; side++) for (let j = 0; j < TABLE.h; j++) for (let i = 0; i < TABLE.w; i++) {
    const s = seasonAt(ms, TABLE.south + i * (TABLE.north - TABLE.south) / (TABLE.w - 1), j * TABLE.high / (TABLE.h - 1), side);
    out[o++] = byte(s.snow); out[o++] = byte(s.blossom); out[o++] = byte(s.leaf); out[o++] = byte(128 / 255 + (s.green * 127 - s.autumn * 128) / 255);
  }
  return out;
}
export const SIDE = { west: 120, east: 150, south: 24, north: 52, w: 150, h: 140 };
export function* sideSteps(isNeighbour, out = new Uint8Array(SIDE.w * SIDE.h * 2)) {
  for (let y = 0, o = 0; y < SIDE.h; y++) {
    const lat = SIDE.south + (y + 0.5) * (SIDE.north - SIDE.south) / SIDE.h;
    for (let x = 0; x < SIDE.w; x++) { const lon = SIDE.west + (x + 0.5) * (SIDE.east - SIDE.west) / SIDE.w, own = !isNeighbour(lat, lon); out[o++] = byte(own ? seaSide(lat, lon) : 0.55); out[o++] = own ? 255 : 0; }
    if (y % 10 === 9) yield;
  }
  return out;
}

export const COLOUR = {
  leaf: { low: [0.112, 0.112, 0.054], wood: [0.036, 0.056, 0.030], k: 0.70 }, fresh: { low: [0.128, 0.138, 0.062], wood: [0.056, 0.084, 0.038], k: 0.65 },
  turned: { red: [0.170, 0.062, 0.030], gold: [0.190, 0.112, 0.040], k: 0.72 }, blossom: { rose: [0.400, 0.262, 0.290], k: 0.50 }, snow: { white: [0.620, 0.680, 0.780], k: 0.94 }, neighbours: 0.45,
};
const f = v => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(6))), v3 = a => `vec3(${a.map(f).join(', ')})`, C = COLOUR;
export const GLSL_SEASON = `
  uniform sampler2D uSeasonT, uSideT; uniform float uSeason;   // uSeason: how far the season has come in (0: not there)
  vec4 signs(float x, float y, float half_){ return textureLod(uSeasonT, vec2(x, (clamp(y, 0.5, ${f(TABLE.h - 0.5)}) + half_) / ${f(TABLE.h * 2)}), 0.0); }
  /** The date's signs at a place: snow, blossom, leaf, the leaf's hue (as the table has them). own: 1 on Japan's own land, 0 on the neighbours'. */
  vec4 seasonSigns(float lat, float lon, float h, float n2, out float own){
    vec2 at = textureLod(uSideT, vec2((lon - ${f(SIDE.west)}) / ${f(SIDE.east - SIDE.west)}, (lat - ${f(SIDE.south)}) / ${f(SIDE.north - SIDE.south)}), 0.0).rg; own = at.g;
    /* (the mainland is colder than the islands at the same latitude: it reads three degrees farther north) */
    float x = ((lat + 3.0 * (1.0 - own) - ${f(TABLE.south)}) / ${f(TABLE.north - TABLE.south)} * ${f(TABLE.w - 1)} + 0.5) / ${f(TABLE.w)}, y = clamp(h + 260.0 * (n2 - 0.5) * smoothstep(150.0, 900.0, h), 0.0, ${f(TABLE.high)}) / ${f(TABLE.high)} * ${f(TABLE.h - 1)} + 0.5;
    return mix(signs(x, y, 0.0), signs(x, y, ${f(TABLE.h)}), at.r);
  }
  vec3 inSeason(vec3 alb, float lat, float lon, float h, float n1, float n2, float wood, float rock){
    if (uSeason <= 0.0) return alb;
    float own; vec4 s = seasonSigns(lat, lon, h, n2, own); float k = mix(${f(C.neighbours)}, 1.0, own) * uSeason, live = (1.0 - rock) * k, hue = s.a * 255.0 - 128.0, fresh = max(hue, 0.0) / 127.0, turned = max(-hue, 0.0) / 128.0;
    alb = mix(alb, mix(${v3(C.leaf.low)}, ${v3(C.leaf.wood)}, wood), ${f(C.leaf.k)} * s.b * live);
    alb = mix(alb, mix(${v3(C.fresh.low)}, ${v3(C.fresh.wood)}, wood), ${f(C.fresh.k)} * fresh * live);
    alb = mix(alb, mix(${v3(C.turned.red)}, ${v3(C.turned.gold)}, n2), ${f(C.turned.k)} * turned * (0.25 + 0.75 * wood) * (0.40 + 0.60 * smoothstep(0.40, 0.80, n1)) * live);
    alb = mix(alb, ${v3(C.blossom.rose)}, ${f(C.blossom.k)} * s.g * (1.0 - 0.65 * wood) * smoothstep(0.42, 0.70, n1 * 0.55 + n2 * 0.45) * own * uSeason);
    return mix(alb, ${v3(C.snow.white)}, ${f(C.snow.k)} * smoothstep(0.12, 0.62, s.r * (0.72 + 0.56 * n1)) * mix(0.42, 1.0, own) * uSeason);
  }
`;
