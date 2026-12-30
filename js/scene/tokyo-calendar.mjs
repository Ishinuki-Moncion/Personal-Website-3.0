import { airAt, seasonAt } from './season.mjs?v=1';

const TOKYO = [35.68, 20], FUJI = 35.36, TOP = 3700, WOODS = 2420;
const PLAIN = { lamps: 0, blossom: 0, green: 0, autumn: 0, leaf: 1, cold: false, fuji: 1 };
export const DAYS = { plain: {}, lamps: { lamps: 1 }, blossom: { blossom: 1 }, green: { green: 1 }, autumn: { autumn: 1 }, winter: { leaf: 0 }, cold: { cold: true, leaf: 0 } };
export function fujiSnow(ms) { const lies = h => seasonAt(ms, FUJI, h).snow >= 0.5; let h = TOP; if (!lies(h)) return 0; while (h > WOODS && lies(h - 40)) h -= 40; return Math.min(1, (TOP - h + 40) / (TOP - WOODS)); }
export function calendarOf(ms = Date.now(), pinned = null) {
  if (pinned && Object.hasOwn(DAYS, pinned)) return { ...PLAIN, ...DAYS[pinned] };
  const { lamps, blossom, green, autumn, leaf } = seasonAt(ms, ...TOKYO); return { lamps, blossom, green, autumn, leaf, cold: airAt(ms, ...TOKYO) < 6, fuji: fujiSnow(ms) };
}
export const momentAsked = (date, now = Date.now()) => { const ms = date ? Date.parse(`${date}T12:00:00+09:00`) : NaN; return Number.isFinite(ms) ? ms : now; };
export const seasonOf = cal => [cal.green, cal.leaf > 0.01 ? Math.min(1, cal.autumn / cal.leaf) : 0, cal.leaf];
export const weathersOf = (cal, now = 'clear') => ['clear', 'cloud', cal.cold || now === 'snow' ? 'snow' : 'rain'];
export const SEVEN = [[1.0, 0.10, 0.08], [1.0, 0.36, 0.05], [1.0, 0.78, 0.10], [0.16, 1.0, 0.24], [0.08, 0.62, 1.0], [0.16, 0.22, 1.0], [0.68, 0.16, 1.0]];
export const sevenAt = u => SEVEN[Math.min(6, Math.max(0, Math.floor(u * 7)))];
export const ROOF_SNOW = 'mix(snowNight(), vec3(0.044, 0.104, 0.112) * uWin.w * (1.0 - uDay), uPale)', ROOF_LAMP = 'mix(0.075, 0.004, uPale)';

export const SEASON_GLSL = `
  uniform float uSnow, uBlossom, uLampsK; uniform vec3 uSeason;
  /* one after the other, not all at once: how far a tree has come (h: its own number, 0..1) when the season has come k */
  float itsTurn(float k, float h){ return smoothstep(h * 0.6, h * 0.6 + 0.4, k); }
  /* a crown's colour that day. sheds: whether it sheds its leaves; gold: as the ginkgos, or russet as the maples; tone: its light and dark */
  vec3 crownBy(vec3 green, float sheds, float gold, float h, float tone){
    vec3 c = mix(green, vec3(0.35, 0.47, 0.20) * tone, uSeason.x * mix(0.22, 0.65, sheds));
    c = mix(c, mix(vec3(0.54, 0.29, 0.16), vec3(0.88, 0.69, 0.17), gold) * tone, sheds * itsTurn(uSeason.y, h));
    return mix(c, vec3(0.37, 0.32, 0.28) * tone, sheds * (1.0 - itsTurn(uSeason.z, h)));   // bare: its twigs
  }
  vec3 sevenAt(float a){ return clamp(abs(fract(clamp(a, 0.0, 1.0) * 0.80 + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
  float snowLies(){ return smoothstep(0.25, 1.0, uSnow); }
  vec3 snowNight(){ return vec3(0.045, 0.058, 0.098) * uWin.w * (1.0 - uDay); }   // by night it holds the city's own light, blue
`;
