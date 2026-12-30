export const LOOK = {
  room: {
    water: [0.0007, 0.0010, 0.0014],
    footLight: 1,
    swell: 0.8,
    grid: 0,
    gridColor: [0.102, 0.880, 1.0],
    haze: [0.050, 0.212, 0.314],
    lowSky: [0.030, 0.105, 0.170],
    stars: 1,
    starLight: 0.85,
  },
  ring: {
    line: 0.55,
    light: 1.55,
    fall: 0.06,
    glow: 0.08,
    haze: 0.5,
    air: [0.0230, 0.8496, 0.9360],
    water: [0.30, 0.19],
    edge: 8,
    edgeLight: 0.21,
    japan: [0.45, 0.55],
  },
  tokyo: {
    sun: [4, 14],
    morning: [10, 0],
    lamp: [2.05, 0.76, 0.15],
    lampBright: [1.42, 0.98, 0.56],
    ownColours: 0.58,
    dark: [0.42, 1.02, 1.14],
    smoke: [0.300, 0.098, 0.019],
    smokeK: 0.36,
    sky: [0.097, 0.031, 0.006],
    bloom: 0.08,
    blueHour: [6, 13],
  },
};

export const num = v => v.toFixed(5), vec3 = a => `vec3(${a.map(num).join(', ')})`;

export const ringAt = (k, [line, halo] = LOOK.ring.japan) => { const t = Math.min(1, Math.max(0, k || 0)); return [1 + (line - 1) * t, 1 + (halo - 1) * t]; };

export function filmLight(el, [whole, gone] = LOOK.tokyo.sun) { const t = Math.min(1, Math.max(0, (gone - el) / (gone - whole))); return t * t * (3 - 2 * t); }

export const AMBER = {
  lights: ['#ec8422', '#ffce78'],
  haze: '#be5c1a',
  around: '#083036',
  smoke: '#d6681e',
  ring: '#dde5e1',
};
export const EARTH = {
  black: '#020a0d',
  white: '#eef2f1',
  coast: '#e6eded',
  land: ['#0b1315', '#9ba3a1'],
  sea: ['#192629', '#4d5b5d'],
  orbit: '#6c8689',
  air: ['#60d6f0', '#e2e9ea', '#8f9fa3'],
  cities: ['#ff9c2a', '#ffc766', '#fff3de'],
  over: [0.20, 0.55, 0.60, 0.92],
  sparks: ['#ffab34', '#ffefcf'],
};
export const AMBER_HOURS = { evening: [6, 12], morning: [12, 6.5] };
export function amberNight(el, dawn = false) { const [a, b] = dawn ? [AMBER_HOURS.morning[1], AMBER_HOURS.morning[0]] : AMBER_HOURS.evening, t = Math.min(1, Math.max(0, (-el - a) / (b - a))); return t * t * (3 - 2 * t); }
const even = hex => { const c = lin(hex), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map(v => v / l); };
export const amberFilm = () => ({
  lamp: even(AMBER.lights[0]), lampBright: even(AMBER.lights[1]), dark: even(AMBER.around), smoke: lin(AMBER.smoke),
  own: 0.16, cool: 0.38,
  haze: [[0.62, 19], [0.045, 6]], air: 0.34, smokeK: 0.30, behind: [0.42, 7.5],
  sky: { zen: [0.008, 0.026, 0.034], mid: [0.030, 0.046, 0.050], hor: [0.200, 0.110, 0.060], amb: [0.070, 0.135, 0.155], limb: [0.40, 0.19, 0.08] },
  deck: { zen: [0.056, 0.049, 0.043], mid: [0.088, 0.066, 0.050], hor: [0.230, 0.140, 0.085], amb: [0.090, 0.135, 0.150], limb: [0.30, 0.17, 0.09] },
});
export const lin = hex => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
const soft = a => `color-mix(in srgb, ${AMBER.ring} ${a}%, transparent)`;
export const OVER = { '--signal': AMBER.ring, '--signal-ink': AMBER.ring, '--line-2': soft(22), '--line-3': soft(46) };
export const litGL = hex => vec3(lin(hex)), shownGL = hex => vec3([1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
