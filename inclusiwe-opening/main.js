// Entry: loads the fonts, then the film. The page contract: DUR, EV, render(t), READY.
import { makeComp } from './gl.js';
import { BOIL } from './crayon.js';
const comp = makeComp(document.getElementById('gl'));
window.DUR = 1;
await Promise.all(['400 40px "Patrick Hand"', '700 40px Gaegu'].map(f => document.fonts.load(f)));
const M = await import('./film.js');
window.DUR = M.DUR; window.EV = M.EV; window.LINES = M.LINES;
window.render = t => { BOIL.step = Math.floor(t * 12 + 1e-6); M.frame(comp, t); };
window.READY = true;
