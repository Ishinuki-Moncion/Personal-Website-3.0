/* THE LOOK, in one place: the owner's pick of five on 24 December 2026, "The mix". A quiet dark room with one thing on still water; the ring drawn as
 * an exact thing; and a film's light in Tokyo's night, nowhere else. The ring's cyan is the page's one light: the floor is black and cyan at every hour.
 *
 * These are the values to tune. What they do is in the shaders that read them: weather.mjs (the room, the water, the ring), stars.mjs, and for Tokyo
 * tokyo-film.mjs and tokyo-relight.mjs. After a change make the stills again: tools/build-scene-still.mjs and tools/build-tokyo-still.mjs.
 * A colour is light, linear [r, g, b], since most of these lie far under what a hex can name. A strength is 0 for none. Pure: no three.js, no DOM. */
export const LOOK = {
  room: {
    water: [0.0007, 0.0010, 0.0014],      // the still water's own colour: nearly black
    footLight: 1,                         // the ring's light on the water, round its foot
    swell: 0.8,                           // how much the still water moves
    grid: 0,                              // the lines on the floor under the water: none. 1 brings them back as they were
    gridColor: [0.102, 0.880, 1.0],
    haze: [0.050, 0.212, 0.314],          // the haze along the horizon
    lowSky: [0.030, 0.105, 0.170],        // the faint light that stands over it, and under it in the water
    stars: 1,                             // how many of the sky's stars: a share of them, the brightest first
    starLight: 0.85,                      // how bright they are
  },
  ring: {
    line: 0.8,                            // the ring's line: half its width, css px
    haze: 0.5,                            // the haze and the glow round it: 1 is what they were before the mix
    edge: 8,                              // a second, finer edge this far outside the line, css px
    edgeLight: 0.95,                      // its strength; 0: no second edge
  },
  tokyo: {
    sun: [4, 14],                         // the film's light is whole while the Sun stands under the first height (degrees), and gone over the second
    morning: [10, 0],                     // before noon it leaves earlier: whole until the Sun is the first height under the horizon, gone at the second, so dawn is cool and clear where dusk is amber
    lamp: [2.05, 0.76, 0.15],             // a dim lamp: deep amber
    lampBright: [1.42, 0.98, 0.56],       // a bright one: paler
    ownColours: 0.58,                     // how much of the city's own colours is left in what is lit
    dark: [0.42, 1.02, 1.14],             // what is not lit: teal
    smoke: [0.300, 0.098, 0.019],         // the smoke, lit by the city, thicker with the distance
    smokeK: 0.36,                         // how thick it is at the horizon
    sky: [0.097, 0.031, 0.006],           // the same smoke low in the clear night's sky
    bloom: 0.08,                          // how much more the lights glow
    blueHour: [6, 13],                    // the evening's deep blue sky stays until the Sun is the first height under the horizon (degrees), and has gone into the smoke at the second
  },
};

/** The same values in a shader's words. */
export const num = v => v.toFixed(5), vec3 = a => `vec3(${a.map(num).join(', ')})`;

/** How much of the film's light Tokyo has with the Sun el degrees high, 0..1. */
export function filmLight(el, [whole, gone] = LOOK.tokyo.sun) { const t = Math.min(1, Math.max(0, (gone - el) / (gone - whole))); return t * t * (3 - 2 * t); }
