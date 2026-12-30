import { addHands } from './japan-hands.mjs?v=2';
import { SMALL } from './japan-hand-more.mjs?v=1';
import { ROUND1, SEALS } from './japan-hands-1.mjs?v=1';
import { ROUND2 } from './japan-hands-2.mjs?v=1';
const more = o => Object.fromEntries(Object.entries(o).map(([k, h]) => [k, { ...h, more: SMALL }]));
addHands(more(ROUND1), SEALS); addHands(more(ROUND2));
