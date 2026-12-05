// InclusiWE: the invitations. One colouring-book page: an invitation at the top, four frames below
// (where the logo's quadrants will sit), and a question in white wax along the bottom that only the dusk wash reveals.
// World coords 3200×1800; the full page is CAM s 0.6.
import { layer, clear, line, fill, dab, text, ellipse, handCircle, smooth, xf, CAM, BOIL, W, H, sx, sy } from './crayon.js';
import { group, clearGroup, part, tube, curve } from './rig.js';
import { PAL } from './pal.js';
import { clamp, lerp, hash, mulberry, track } from '/core/lib.js';
const K = PAL.crayon;
export const DUR = 30;
const pr = (t, a, b) => clamp((t - a) / (b - a));

// —— dialogue (t = speech start; d from voices/dur.json) ——
export const LINES = [
  { id: 'l01_friend', who: 'friend', t: 0.4, d: 1.997, text: 'Saturday lunch? Everyone coming?' },
  { id: 'l02_grandchild', who: 'grand', t: 3.4, d: 1.506, text: 'There are steps, Ah Ma.' },
  { id: 'l03_ahma', who: 'ahma', t: 5.8, d: 1.934, text: 'Go on. Send me pictures.' },
  { id: 'l04_child', who: 'boy', t: 9.4, d: 0.851, text: 'Will it be loud?' },
  { id: 'l05_mei', who: 'mei', t: 13.2, d: 2.419, text: 'Has anyone checked what I can eat?' },
  { id: 'l06_friend', who: 'friend', t: 15.8, d: 0.815, text: "I'm not sure." },
  { id: 'l07_sara', who: 'sara', t: 18.0, d: 1.489, text: 'Do they use flashing lights?' },
  { id: 'l08_friend', who: 'friend', t: 20.6, d: 0.77, text: "We don't know." },
  { id: 'l09_narrator', who: 'narrator', t: 24.6, d: 3.339, text: 'Why should making memories mean leaving someone behind?' },
];
const talking = (who, t) => LINES.some(L => L.who === who && t >= L.t && t < L.t + L.d) && Math.floor(t * 8) % 2 === 0;
const QUESTION = 'Why should making memories mean leaving someone behind?';

// —— page layout ——
const FR = [
  { x0: 260, y0: 430, x1: 1560, y1: 990 }, { x0: 1640, y0: 430, x1: 2940, y1: 990 },
  { x0: 260, y0: 1040, x1: 1560, y1: 1600 }, { x0: 1640, y0: 1040, x1: 2940, y1: 1600 },
];
FR.forEach(f => { f.floor = f.y1 - 90; });
const BUB = { x0: 1200, y0: 70, x1: 2120, y1: 360 };

// —— camera: world centre + zoom ——
const camT = track([
  [0, [1640, 218, 1.55]], [0.9, [1640, 222, 1.52]], [2.6, [1600, 560, 0.68]], [2.9, [1600, 560, 0.68]],
  [3.8, [900, 705, 1.2]], [9.0, [885, 712, 1.32]],
  [9.8, [2290, 705, 1.25]], [13.0, [2330, 712, 1.3]],
  [13.8, [820, 1255, 1.3]], [15.6, [900, 1290, 1.3]], [17.0, [1050, 1310, 1.25]],
  [17.8, [2290, 1315, 1.3]], [22.4, [2295, 1318, 1.33]],
  [23.4, [1600, 900, 0.6]], [25.4, [1600, 900, 0.6]], [30, [1600, 905, 0.64]],
]);

// —— events for the mix ——
export const EV = [];
const ev = (t, type, o = {}) => EV.push({ t: +t.toFixed(3), type, ...o });
LINES.forEach(L => ev(L.t, 'voice', { id: L.id }));
ev(0, 'room');
[[0.0, 0.8, 0.2], [0.45, 1.0, 0.0], [1.4, 1.4, -0.4], [2.9, 0.8, -0.5], [3.4, 0.9, 0.3], [9.0, 0.7, 0.4], [13.0, 0.7, -0.4], [17.5, 0.6, 0.4]].forEach(([t, d, pan]) => ev(t, 'scratch', { dur: d, pan }));
[[1.0, 1.4, 0.1], [4.0, 0.8, 0.4], [4.4, 1.6, -0.2], [10.0, 2.0, 0.3], [13.9, 0.4, -0.2], [14.2, 1.6, -0.3]].forEach(([t, d, pan]) => ev(t, 'scribble', { dur: d, pan }));
ev(5.9, 'thump', { pan: 0.4, soft: 1 }); ev(15.9, 'thump', { pan: 0.3 });
for (let k = 0; k < 16; k++) ev(18.0 + k * 0.25, 'blink', { pan: -0.3 + (k % 5) * 0.15 });
ev(10.4, 'write', { dur: 0.6, pan: 0.5 }); ev(20.0, 'write', { dur: 0.6, pan: 0.6 });
ev(21.8, 'silence', { dur: 0.8 });
ev(22.6, 'setdown');
ev(23.4, 'brush', { dur: 1.6, dir: 1 }); ev(22.7, 'write', { dur: 1.2, pan: 0 });
ev(28.6, 'glock');
[['A', 0], ['B', 6.3], ['C', 19], ['D', 21.8], ['E', 22.6]].forEach(([id, t]) => ev(t, 'cue', { id }));

// —— layers ——
const BG = { f: layer(), l: layer() }, TXT = layer(), WASH = layer(), CH = group(), FX = layer();
const LW = 6;
const lo = (seed, draw = 1, ex = {}) => ({ w: LW, seed, draw, ...ex });
const fo = (col, seed, draw = 1, ex = {}) => ({ col, p: 0.74, gap: 9, w: 11, ang: 0.6, seed, draw, over: 3, ...ex });
const ID = pts => pts;

// ———————————— people ————————————
function Tf(o) { const k = o.flip ? -1 : 1; return pts => xf(pts, { x: o.x, y: o.y, s: o.s || 1, sx: k }); }

function head(C, P, o) {
  const R = o.R, cx = o.hx, cy = o.hy, sd = o.seed, d = o.draw ?? 1, s = o.s || 1;
  const at = (x, y) => [cx + x, cy + y];
  const hairF = fo(o.hairCol, sd + 1, d, { p: 0.86, gap: 7, w: 9, ang: 1.2, over: 2 });
  if (o.view === 'back') {
    if (o.hair === 'long') part(C, P(smooth([at(-R * 1.1, -R * 0.2), at(-R * 0.95, -R * 0.95), at(0, -R * 1.12), at(R * 0.95, -R * 0.95), at(R * 1.1, -R * 0.2), at(R * 1.15, R * 1.5), at(-R * 1.15, R * 1.5)], 5)), hairF, lo(sd + 2, d));
    else part(C, P(ellipse(cx, cy, R * 1.05, R * 1.02, 40)), hairF, lo(sd + 2, d));
    return;
  }
  const lx = (o.look || 0) * R;
  if (o.hair === 'long') part(C, P(smooth([at(-R * 1.12, -R * 0.2), at(-R * 0.98, -R * 0.98), at(0, -R * 1.14), at(R * 0.98, -R * 0.98), at(R * 1.12, -R * 0.2), at(R * 1.16, R * 1.45), at(-R * 1.16, R * 1.45)], 5)), hairF, lo(sd + 2, d));
  if (o.hair === 'bun') { const b = o.look ? at(-R * 0.8, -R * 0.78) : at(0, -R * 1.12); part(C, P(handCircle(b[0], b[1], R * 0.38, sd + 3, 0, 24)), hairF, lo(sd + 4, d)); }
  // face
  part(C, P(ellipse(cx, cy, R, R * 0.95, 40)), fo(K.peach, sd + 5, d, { p: 0.5, gap: 9, w: 11 }), lo(sd + 6, d));
  // hair cap: filled, outlined on its outer edge only
  const arc = []; for (let i = 0; i <= 24; i++) { const a = Math.PI - 0.32 + (Math.PI + 0.64) * i / 24; arc.push(at(Math.cos(a) * R * 1.07, Math.sin(a) * R * 1.03)); }
  const fr = []; for (let i = 0; i <= 8; i++) { const u = i / 8; fr.push(at(lerp(R * 0.98, -R * 0.98, u) + lx * 0.4, -R * (0.28 + (i % 2 ? 0.12 : 0)) - (o.hair === 'bun' ? R * 0.12 : 0))); }
  part(C, P(smooth([...arc, ...fr], 2)), hairF, null);
  line(C.l, P(arc), lo(sd + 7, d));
  if (o.hair === 'bob' || o.hair === 'long') for (const sg of [-1, 1]) part(C, P(smooth([at(sg * R * 1.08, -R * 0.4), at(sg * R * 0.8, -R * 0.36), at(sg * R * 0.82, R * 0.55), at(sg * R * 1.1, R * 0.6)], 3)), hairF, lo(sd + 8 + sg, d, { w: 5 }));
  // eyes
  const ex = o.expr || 'awake';
  [-1, 1].forEach((sg, i) => {
    const x = cx + lx + sg * 0.36 * R, y = cy + 0.06 * R;
    if (ex === 'closed' || ex === 'down') line(C.l, P([[x - 0.15 * R, y], [x, y + 0.09 * R], [x + 0.15 * R, y]]), lo(sd + 10 + i, d, { w: 4.5, taper: 0.3 }));
    else {
      part(C, P(ellipse(x, y, 0.1 * R, 0.13 * R, 14)), { col: K.ink, p: 1, gap: 3, w: 5, over: 0.5, seed: sd + 10 + i, draw: d }, lo(sd + 12 + i, d, { w: 3.5 }), { occ: false });
      if (d >= 1) dab(C.l, ...P([[x + 0.035 * R, y - 0.05 * R]])[0], 2.3 * s, { col: K.white, p: 1, seed: sd + 14 + i, gap: 2, w: 3 });
    }
    if (ex === 'worried') line(C.l, P([[x - 0.15 * R, y - 0.3 * R + sg * 0.06 * R], [x + 0.15 * R, y - 0.3 * R - sg * 0.06 * R]]), lo(sd + 16 + i, d, { w: 4 }));
    if (o.glasses) line(C.l, P(handCircle(x, y, 0.25 * R, sd + 18 + i, 0.08, 24)), lo(sd + 18 + i, d, { w: 3.5, p: 0.85 }));
  });
  if (o.glasses) line(C.l, P([[cx + lx - 0.11 * R, cy + 0.03 * R], [cx + lx + 0.11 * R, cy + 0.03 * R]]), lo(sd + 21, d, { w: 3.5 }));
  // cheeks
  if (d >= 1) [-1, 1].forEach((sg, i) => dab(C.f, ...P([[cx + lx + sg * 0.6 * R, cy + 0.36 * R]])[0], 0.17 * R * s, { col: K.pink, p: 0.75, seed: sd + 22 + i, sq: 0.75 }));
  // mouth
  const mx = cx + lx, my = cy + 0.55 * R;
  if (o.talk) part(C, P(ellipse(mx, my, 0.13 * R, 0.11 * R, 16)), { col: K.coral, p: 0.85, gap: 3, w: 4, over: 0.5, seed: sd + 24, draw: d }, lo(sd + 25, d, { w: 4 }), { occ: false });
  else if (ex === 'smile') line(C.l, P([[mx - 0.17 * R, my - 0.05 * R], [mx, my + 0.08 * R], [mx + 0.17 * R, my - 0.05 * R]]), lo(sd + 26, d, { w: 4.5 }));
  else if (ex === 'worried' || ex === 'down') line(C.l, P([[mx - 0.12 * R, my + 0.05 * R], [mx, my - 0.02 * R], [mx + 0.12 * R, my + 0.05 * R]]), lo(sd + 26, d, { w: 4.5 }));
  else line(C.l, P([[mx - 0.1 * R, my], [mx, my + 0.05 * R], [mx + 0.1 * R, my]]), lo(sd + 26, d, { w: 4.5 }));
}

// standing person; origin = between the soles. o: child, top, bottom, hair, hairCol, expr, look, view, arms {L, R}, hold(P), talk
function person(C, o) {
  const P = Tf(o), d = o.draw ?? 1, sd = o.seed, k = o.child ? 0.62 : 1, w = o.child ? 0.82 : 1;
  const R = o.child ? 50 : 54, top = -212 * k, hip = -112 * k;
  const skinF = fo(K.peach, sd + 20, d, { p: 0.5 });
  const legF = fo(o.bottom, sd + 21, d, { p: 0.78, ang: 1.3 });
  const topF = fo(o.top, sd + 22, d, { p: 0.78 });
  for (const sg of [-1, 1]) {
    const leg = [[sg * 16 * w, hip + 6], [sg * 17 * w, hip / 2], [sg * 18 * w, -16]];
    part(C, P(tube(curve(leg, 4), 24 * w)), o.child ? skinF : legF, lo(sd + 30 + sg, d));
    part(C, P(ellipse(sg * 20 * w, -6, 17 * w, 10, 18)), fo(K.brown, sd + 33 + sg, d, { p: 0.85, gap: 5, w: 7 }), lo(sd + 35 + sg, d));
  }
  if (o.child) part(C, P(smooth([[-30 * w, hip - 6], [30 * w, hip - 6], [34 * w, hip + 26], [-34 * w, hip + 26]], 3)), legF, lo(sd + 37, d));
  const arms = o.arms || {};
  const aL = arms.L || [[-34 * w, top + 12], [-50 * w, (top + hip) / 2 + 4], [-54 * w, hip + 4]];
  const aR = arms.R || [[34 * w, top + 12], [50 * w, (top + hip) / 2 + 4], [54 * w, hip + 4]];
  const back = o.view === 'back';
  const arm = (a, s0) => { part(C, P(tube(curve(a, 4), 17 * w)), topF, lo(s0, d)); part(C, P(handCircle(a[a.length - 1][0], a[a.length - 1][1], 10 * w, s0 + 1, 0, 18)), skinF, lo(s0 + 1, d, { w: 5 })); };
  if (back) { arm(aL, sd + 50); arm(aR, sd + 54); }
  part(C, P(smooth([[-36 * w, top], [36 * w, top], [46 * w, hip + (o.child ? 4 : 14)], [-46 * w, hip + (o.child ? 4 : 14)]], 3)), topF, lo(sd + 40, d));
  if (o.hold) o.hold(P);
  if (!back) { arm(aL, sd + 50); arm(aR, sd + 54); }
  if (o.front) o.front(P);
  head(C, P, { R, hx: 0, hy: top - R * 0.86, hair: o.hair, hairCol: o.hairCol, expr: o.expr, look: o.look, view: o.view, glasses: o.glasses, talk: o.talk, seed: sd + 100, draw: d, s: o.s });
}

// Ah Ma, seated side-on in her wheelchair (facing right); origin = the floor under the big wheel
function ahma(C, o) {
  const P = Tf(o), d = o.draw ?? 1, sd = o.seed;
  const Y = -112;   // seat height above the floor
  const at = pts => pts.map(([x, y]) => [x, y + Y]);
  const ink = (pts, s0, w = 6, ex = {}) => line(C.l, P(at(pts)), lo(s0, d, { w, ...ex }));
  // chair back and seat
  ink([[-50, 2], [-60, -142]], sd + 1, 7); ink([[-60, -142], [-86, -148]], sd + 2, 7);
  part(C, P(at(smooth([[-54, -8], [66, -8], [68, 8], [-54, 8]], 2))), fo(K.silver, sd + 3, d, { p: 0.8, gap: 6, w: 8 }), lo(sd + 4, d));
  const skinF = fo(K.peach, sd + 5, d, { p: 0.5 });
  // shin and shoe
  part(C, P(at(tube(curve([[60, -10], [68, 40], [72, 84]], 4), 22))), skinF, lo(sd + 6, d));
  part(C, P(at(ellipse(88, 92, 20, 10, 18))), fo(K.brown, sd + 7, d, { p: 0.85, gap: 5, w: 7 }), lo(sd + 8, d));
  // skirt over the thighs, cardigan
  part(C, P(at(smooth([[-36, -30], [64, -32], [74, 6], [-32, 8]], 3))), fo(K.coral, sd + 9, d), lo(sd + 10, d));
  part(C, P(at(smooth([[-38, -130], [14, -134], [30, -22], [-42, -18]], 3))), fo(K.teal, sd + 11, d), lo(sd + 12, d));
  // footrest, caster
  ink([[58, 8], [76, 96]], sd + 13, 6); ink([[70, 100], [110, 100]], sd + 14, 7);
  line(C.l, P(at(handCircle(84, 100, 12, sd + 15, 0.1, 20))), lo(sd + 15, d, { w: 5 }));
  // head
  head(C, P, { R: 54, hx: -8, hy: Y - 130 - 48, hair: 'bun', hairCol: K.silver, expr: o.expr, look: 0.28, glasses: true, talk: o.talk, seed: sd + 100, draw: d, s: o.s });
  // arm: in her lap, or waving them on
  const a = o.wave ? [[-6, -118], [30, -150], [40, -196]] : [[-10, -118], [8, -72], [48, -48]];
  part(C, P(at(tube(curve(a, 4), 18))), fo(K.teal, sd + 20, d), lo(sd + 21, d));
  part(C, P(at(handCircle(a[2][0] + (o.wave ? 2 : 8), a[2][1] - (o.wave ? 8 : 0), 10, sd + 22, 0, 18))), skinF, lo(sd + 22, d, { w: 5 }));
  // the big wheel, in front of everything (lines only)
  const wc = [-12, 46];
  line(C.l, P(at(handCircle(wc[0], wc[1], 66, sd + 30, 0.08, 48))), lo(sd + 30, d, { w: 7 }));
  line(C.l, P(at(handCircle(wc[0], wc[1], 54, sd + 31, 0.05, 44))), lo(sd + 31, d, { w: 3.5, p: 0.7 }));
  for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI + 0.3; ink([[wc[0] + Math.cos(an) * 52, wc[1] + Math.sin(an) * 52], [wc[0] - Math.cos(an) * 52, wc[1] - Math.sin(an) * 52]], sd + 32 + i, 2.5, { p: 0.55 }); }
  dab(C.f, ...P(at([wc]))[0], 8 * (o.s || 1), { col: K.silver, p: 0.9, seed: sd + 40 });
}

function rabbit(C, P, x, y, sd, d, sc = 1) {
  const R = (pts) => P(pts.map(([px, py]) => [x + px * sc, y + py * sc]));
  const F = fo(K.sky, sd, d, { p: 0.8, gap: 6, w: 8 });
  for (const sg of [-1, 1]) { part(C, R(ellipse(sg * 10, -74, 7, 20, 18, 0, Math.PI * 2, sg * 0.25)), F, lo(sd + 2 + sg, d, { w: 4.5 })); }
  part(C, R(ellipse(0, 0, 26, 30, 28)), F, lo(sd + 5, d, { w: 5 }));
  part(C, R(handCircle(0, -42, 22, sd + 6, 0, 26)), F, lo(sd + 7, d, { w: 5 }));
  for (const sg of [-1, 1]) dab(C.l, ...R([[sg * 8, -44]])[0], 3, { col: K.ink, p: 1, seed: sd + 9 + sg, gap: 2, w: 3 });
}
function tiffin(C, P, x, y, sd, d) {   // a three-tier tiffin carrier; (x, y) = bottom centre
  const R = pts => P(pts.map(([px, py]) => [x + px, y + py]));
  for (let i = 0; i < 3; i++) { const b = -i * 34; part(C, R(smooth([[-44, b - 32], [44, b - 32], [46, b], [-46, b]], 2)), fo(K.saffron, sd + i * 3, d, { p: 0.85, gap: 6, w: 8 }), lo(sd + 1 + i * 3, d, { w: 5 })); }
  line(C.l, R([[-40, -100], [-40, -134], [40, -134], [40, -100]]), lo(sd + 12, d, { w: 5 }));
}

// ———————————— the page ————————————
function frameBox(L, f, i, draw) { line(L, [[f.x0, f.y0], [f.x1, f.y0 + 3], [f.x1 - 2, f.y1], [f.x0 + 2, f.y1 - 2], [f.x0, f.y0]], { w: 8, seed: 300 + i * 7, draw, boil: 0.6, p: 0.9 }); }
function wall(F, L, f, i, d, col, cd) {   // the frame's room: a floor line, the wall hatched only part way
  line(L, [[f.x0 + 6, f.floor], [f.x1 - 6, f.floor + 4]], { w: 6, seed: 320 + i, draw: d, boil: 0.6 });
  fill(F, [[f.x0 + 10, f.y0 + 10], [f.x1 - 10, f.y0 + 10], [f.x1 - 10, f.floor], [f.x0 + 10, f.floor]], { col, p: 0.55, gap: 14, w: 14, ang: 1.1, seed: 330 + i, draw: cd, boil: 0, over: 2 });
}

function drawPage(t) {
  const F = BG.f, L = BG.l;
  // the invitation
  const bd = pr(t, 0.0, 0.8);
  const bub = smooth([[BUB.x0, BUB.y0 + 40], [(BUB.x0 + BUB.x1) / 2, BUB.y0 - 6], [BUB.x1, BUB.y0 + 40], [BUB.x1 + 10, BUB.y1 - 50], [1500, BUB.y1], [1330, BUB.y1 + 4], [1240, BUB.y1 + 60], [1250, BUB.y1 - 10], [BUB.x0 - 6, BUB.y1 - 60]], 6);
  fill(F, bub, { col: K.saffron, p: 0.5, gap: 12, w: 13, ang: 0.4, seed: 401, draw: pr(t, 1.0, 2.4), boil: 0, over: 6 });
  line(L, bub, { w: 8, seed: 402, draw: bd, boil: 0.6 });
  if (t > 0.45) text(L, 'Saturday lunch?', sx(1680), sy(215), { size: 104 * CAM.s, font: 'Gaegu', weight: 700, reveal: pr(t, 0.45, 1.5), seed: 403, p: 0.95, stroke: 2 });
  if (t > 1.55) text(L, 'Everyone coming?', sx(1680), sy(310), { size: 70 * CAM.s, font: 'Gaegu', weight: 700, reveal: pr(t, 1.55, 2.4), seed: 404, p: 0.9, stroke: 1.5 });
  // four empty frames: the colouring-book page
  FR.forEach((f, i) => frameBox(L, f, i, pr(t, 1.5 + 0.22 * i, 2.1 + 0.22 * i)));

  // frame 1: the door with three steps
  const f1 = FR[0];
  if (t > 2.9) {
    const d = pr(t, 2.9, 3.7);
    wall(F, L, f1, 0, d, K.ochre, 0.5 * pr(t, 4.4, 6.0));
    const door = [[1312, 568], [1468, 572], [1470, 790], [1310, 790]];
    part({ k: F, f: F, l: L }, door, { col: K.brown, p: 0.8, gap: 8, w: 10, ang: 1.5, seed: 340, draw: pr(t, 3.2, 3.9), boil: 0 }, { w: 7, seed: 341, draw: d, boil: 0.6 }, { occ: false, kn: false });
    dab(F, 1440, 690, 8, { col: K.saffron, p: 0.95, seed: 342, boil: 0 });
    const sd = pr(t, 3.5, 4.4);
    [[1180, 863, 1530, 900], [1222, 826, 1530, 863], [1264, 790, 1530, 826]].forEach(([a, b, c, e], i) => {
      const q = [[a, b], [c, b], [c, e], [a, e]];
      fill(F, q, { col: K.silver, p: 0.75, gap: 8, w: 10, ang: 0.15, seed: 350 + i, draw: pr(t, 4.0 + i * 0.2, 4.6 + i * 0.2), boil: 0 });
      line(L, [...q, q[0]], { w: 6.5, seed: 355 + i, draw: clamp(sd * 3 - i), boil: 0.6 });
    });
  }
  // frame 2: the boy's room
  const f2 = FR[1];
  if (t > 9.0) {
    const d = pr(t, 9.0, 9.7);
    wall(F, L, f2, 1, d, K.sky, 0.5 * pr(t, 10.0, 12.0));
    // the reply on the phone
    if (t > 10.3) {
      const mb = smooth([[2440, 478], [2900, 474], [2906, 596], [2520, 600], [2470, 640], [2482, 600], [2436, 598]], 4);
      fill(F, mb, { col: K.white, p: 0.9, gap: 6, w: 9, seed: 362, boil: 0 });
      line(L, mb, { w: 6, seed: 363, draw: pr(t, 10.3, 10.6), boil: 0.6 });
      text(L, 'Maybe another day', sx(2671), sy(556), { size: 58 * CAM.s, font: 'Patrick Hand', reveal: pr(t, 10.4, 11.0), seed: 364, p: 1, stroke: 1 });
    }
  }
  // frame 3: Mei's table
  const f3 = FR[2];
  if (t > 13.0) {
    const d = pr(t, 13.0, 13.6);
    wall(F, L, f3, 2, d, K.green, 0.5 * pr(t, 14.2, 15.8));
    const top = [[1040, 1330], [1440, 1330], [1462, 1362], [1020, 1362]];
    fill(F, top, { col: K.brown, p: 0.8, gap: 8, w: 10, ang: 0.1, seed: 372, draw: pr(t, 13.3, 13.9), boil: 0 });
    line(L, [...top, top[0]], { w: 7, seed: 373, draw: d, boil: 0.6 });
    line(L, [[1060, 1362], [1066, f3.floor]], { w: 7, seed: 374, draw: d, boil: 0.6 }); line(L, [[1420, 1362], [1414, f3.floor]], { w: 7, seed: 375, draw: d, boil: 0.6 });
  }
  // frame 4: party lights, the RSVP card
  const f4 = FR[3];
  if (t > 17.5) {
    const d = pr(t, 17.5, 18.0);
    wall(F, L, f4, 3, d, K.ochre, 0.5 * pr(t, 18.2, 20.0));
    const wire = []; for (let i = 0; i <= 24; i++) { const u = i / 24; wire.push([lerp(1660, 2920, u), 1100 + 70 * Math.sin(u * Math.PI) + 10 * Math.sin(u * 3 * Math.PI)]); }
    line(L, wire, { w: 4.5, seed: 380, draw: d, boil: 0.6 });
    if (t > 19.8) {
      const card = [[2620, 1300], [2870, 1294], [2876, 1430], [2616, 1436]];
      fill(F, card, { col: K.white, p: 0.9, gap: 6, w: 9, seed: 382, boil: 0 });
      line(L, [...card, card[0]], { w: 6, seed: 383, draw: pr(t, 19.8, 20.1), boil: 0.6 });
      line(L, [[2700, 1436], [2680, f4.floor]], { w: 6, seed: 384, draw: pr(t, 19.8, 20.1), boil: 0.6 }); line(L, [[2790, 1436], [2810, f4.floor]], { w: 6, seed: 385, draw: pr(t, 19.8, 20.1), boil: 0.6 });
      text(L, "Can't join", sx(2746), sy(1386), { size: 62 * CAM.s, font: 'Patrick Hand', col: K.ink, reveal: pr(t, 20.0, 20.6), seed: 386, p: 1, stroke: 1 });
    }
  }
}

function bulbs(F, FX, t) {
  const cols = [K.saffron, K.coral, K.sky, K.green, K.pink];
  const ph = Math.floor((t - 18.0) * 4);
  for (let i = 0; i < 11; i++) {
    const u = (i + 0.5) / 11, x = lerp(1660, 2920, u), y = 1100 + 70 * Math.sin(u * Math.PI) + 10 * Math.sin(u * 3 * Math.PI) + 26;
    const lit = t >= 18.0 && t < 22.4 && (i + ph) % 2 === 0;
    const b = ellipse(x, y, 13, 19, 18);
    fill(F, b, { col: cols[i % 5], p: lit ? 1 : 0.5, gap: 4, w: 6, seed: 390 + i, over: 1 });
    line(FX, b, { w: 4, seed: 400 + i, p: 0.9 });
    if (lit) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + hash(i + ph) * 0.6; line(FX, [[x + Math.cos(a) * 30, y + Math.sin(a) * 34], [x + Math.cos(a) * 52, y + Math.sin(a) * 58]], { w: 4.5, col: cols[i % 5], p: 0.95, seed: 410 + i * 7 + k }); }
  }
}

// —— the dusk wash: two brush bands, top right-to-left, then bottom left-to-right along the question ——
const BANDS = [
  { y0: -300, y1: 2100, t0: 23.4, t1: 25.0, dir: 1, seed: 2 },
];
const X0 = -260, X1 = 3460;
function bandFront(b, t) { const u = clamp((t - b.t0) / (b.t1 - b.t0)); const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; const v = 0.15 * u + 0.85 * e; return b.dir > 0 ? lerp(X0, X1, v) : lerp(X1, X0, v); }
function drawWash(LW, t) {
  const g = LW.g; g.save();
  g.setTransform(CAM.s, 0, 0, CAM.s, W / 2 - CAM.x * CAM.s, H / 2 - CAM.y * CAM.s);
  for (const b of BANDS) {
    if (t < b.t0) continue;
    const f = bandFront(b, t), moving = t < b.t1;
    const top = [], bot = [];
    for (let x = X0; x <= X1; x += 40) {
      top.push([x, b.y0 + 10 * (Math.sin(x * 0.02 + b.seed) + 0.6 * Math.sin(x * 0.037 + b.seed * 3)) + 10 * hash(x * 0.37 + b.seed)]);
      bot.push([x, b.y1 + 10 * (Math.sin(x * 0.021 + b.seed * 2) + 0.5 * Math.sin(x * 0.041 + b.seed)) + 10 * hash(x * 0.71 + b.seed)]);
    }
    const frontX = y => f + b.dir * 70 * Math.sin(clamp((y - b.y0) / (b.y1 - b.y0)) * Math.PI) + 12 * Math.sin(y * 0.05);
    g.save(); g.beginPath();
    if (b.dir > 0) { g.moveTo(X0 - 50, b.y0 - 200); for (let y = b.y0 - 200; y <= b.y1 + 200; y += 20) g.lineTo(frontX(y), y); g.lineTo(X0 - 50, b.y1 + 200); }
    else { g.moveTo(X1 + 50, b.y0 - 200); for (let y = b.y0 - 200; y <= b.y1 + 200; y += 20) g.lineTo(frontX(y), y); g.lineTo(X1 + 50, b.y1 + 200); }
    g.closePath(); g.clip();
    const shape = new Path2D(); top.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y)); for (let i = bot.length - 1; i >= 0; i--) shape.lineTo(bot[i][0], bot[i][1]); shape.closePath();
    g.fillStyle = '#000'; g.globalAlpha = 0.97; g.fill(shape);
    g.save(); g.clip(shape);
    const R = mulberry(b.seed * 97);
    for (let i = 0; i < 26; i++) {
      const yy = lerp(b.y0, b.y1, R()), wdt = 6 + R() * 26, dark = R() < 0.55;
      g.beginPath(); for (let x = X0; x <= X1; x += 60) { const y = yy + 10 * Math.sin(x * 0.004 + i) + 4 * Math.sin(x * 0.02 + i * 2); x === X0 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.lineWidth = dark ? wdt : wdt * 0.5; g.globalCompositeOperation = dark ? 'source-over' : 'destination-out'; g.globalAlpha = dark ? 0.1 + R() * 0.1 : 0.015 + R() * 0.02; g.strokeStyle = '#000'; g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.beginPath(); for (let y = b.y0 - 80; y <= b.y1 + 80; y += 16) { const x = frontX(y) - b.dir * 14; y === b.y0 - 80 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.lineWidth = moving ? 34 : 22; g.globalAlpha = moving ? 0.3 : 0.12; g.stroke();
    g.restore(); g.restore();
  }
  g.restore();
}

// ———————————— the cast ————————————
function drawCast(t) {
  const C = CH;
  // the friend who sent the invitation
  head(C, ID, { R: 62, hx: 1085, hy: 262, hair: 'short', hairCol: K.brown, expr: 'smile', look: 0.2, talk: talking('friend', t), seed: 500, draw: pr(t, 0.6, 1.2), s: 1.15 });
  // frame 1: Ah Ma and her grandchild
  if (t > 3.0) {
    ahma(C, { x: 640, y: FR[0].floor, s: 1.2, seed: 600, draw: pr(t, 3.0, 3.7), expr: t > 7.9 ? 'down' : 'smile', wave: t > 5.8 && t < 7.4, talk: talking('ahma', t) });
    const point = t > 3.4;
    person(C, { x: 980, y: FR[0].floor, s: 1.2, child: true, seed: 700, draw: pr(t, 3.15, 3.85), top: K.saffron, bottom: K.sky, hair: 'short', hairCol: K.brown, look: point ? -0.3 : 0, expr: t > 5.8 ? 'worried' : 'awake', talk: talking('grand', t),
      arms: point ? { R: [[27, -123], [58, -128], [92, -142]] } : null });
    if (t > 5.8) tiffinlessBag(C, 1110, FR[0].floor, pr(t, 5.8, 6.3));
  }
  // frame 2: the boy, his toy, his parent
  if (t > 9.0) {
    const hug = t > 9.4;
    person(C, { x: 2110, y: FR[1].floor, s: 1.25, seed: 800, draw: pr(t, 9.05, 9.7), top: K.green, bottom: K.sky, hair: 'bob', hairCol: K.brown, look: 0.25, expr: t > 9.8 ? 'down' : 'awake',
      arms: { R: [[34, -200], [62, -170], [72, -214]] }, front: P => { const ph = P([[70, -228]])[0]; part(C, [[ph[0] - 16, ph[1] - 28], [ph[0] + 16, ph[1] - 28], [ph[0] + 16, ph[1] + 28], [ph[0] - 16, ph[1] + 28]], fo(K.ink, 810, pr(t, 9.3, 9.7), { p: 0.9, gap: 4, w: 6 }), lo(811, pr(t, 9.3, 9.7), { w: 4 })); } });
    person(C, { x: 2350, y: FR[1].floor, s: 1.25, child: true, seed: 900, draw: pr(t, 9.15, 9.8), top: K.coral, bottom: K.sky, hair: 'short', hairCol: K.brown, look: hug ? -0.15 : 0.1, expr: hug ? 'worried' : 'awake', talk: talking('boy', t),
      arms: hug ? { L: [[-27, -123], [-30, -100], [6, -96]], R: [[27, -123], [30, -100], [-4, -92]] } : { R: [[27, -123], [40, -100], [46, -72]] },
      hold: P => rabbit(C, P, hug ? 0 : 46, hug ? -80 : -40, 920, pr(t, 9.3, 9.8), hug ? 0.85 : 0.75) });
  }
  // frame 3: Mei, the menu, her tiffin carrier
  if (t > 13.0) {
    const set = t > 15.9, d = pr(t, 13.0, 13.7);
    person(C, { x: 760, y: FR[2].floor, s: 1.25, seed: 1000, draw: d, top: K.saffron, bottom: K.teal, hair: 'bob', hairCol: K.brown, look: set ? 0.3 : 0.15, expr: set ? 'down' : 'awake', talk: talking('mei', t),
      arms: { R: [[34, -200], [62, -170], [50, -146]], L: set ? [[-34, -200], [-50, -158], [-54, -108]] : [[-34, -200], [-56, -152], [-64, -108]] },
      front: P => {
        const m = P([[-4, -214], [92, -220], [96, -88], [0, -84]]);
        part(C, m, { col: K.white, p: 0.95, gap: 5, w: 8, seed: 1010, draw: pr(t, 13.3, 13.8) }, lo(1011, pr(t, 13.3, 13.8)));
        for (let r = 0; r < 4; r++) line(C.l, P([[12, -196 + r * 26], [78, -198 + r * 26]]), lo(1012 + r, pr(t, 13.5, 13.9), { w: 3, p: 0.5 }));
        if (t > 13.9) { const c = P([[48, -148]])[0]; text(C.l, '?', sx(c[0]), sy(c[1]) + 46 * CAM.s, { size: 150 * CAM.s, font: 'Gaegu', weight: 700, col: K.coral, reveal: pr(t, 13.9, 14.2), seed: 1020, p: 1, stroke: 3 }); }
        if (!set) tiffin(C, P, -64, -4, 1030, pr(t, 13.4, 14.0));
      } });
    if (set) tiffin(C, ID, 1230, 1330, 1030, 1);
  }
  // frame 4: Sara
  if (t > 17.6) {
    const back = t > 20.0, hand = t > 18.6 && !back;
    person(C, { x: 2250, y: FR[3].floor, s: 1.25, seed: 1100, draw: pr(t, 17.6, 18.2), top: K.sky, bottom: K.teal, hair: 'long', hairCol: K.brown, look: 0.1, view: back ? 'back' : 'front', expr: hand ? 'closed' : 'awake', talk: talking('sara', t),
      arms: hand ? { R: [[34, -200], [66, -250], [30, -300]] } : null });
  }
}
function tiffinlessBag(C, x, y, d) {   // Ah Ma's handbag, left by the door
  const b = smooth([[x - 46, y - 70], [x + 46, y - 70], [x + 54, y - 4], [x - 54, y - 4]], 3);
  part(C, b, fo(K.coral, 1200, d, { p: 0.85, gap: 6, w: 8 }), lo(1201, d));
  line(C.l, [[x - 30, y - 70], [x - 22, y - 112], [x + 22, y - 112], [x + 30, y - 70]], lo(1202, d, { w: 5 }));
}

export function frame(comp, t) {
  [CAM.x, CAM.y, CAM.s] = camT(t);
  BOIL.amp = t > 28.0 ? 0.5 : 1;
  clearGroup(CH); [BG.f, BG.l, TXT, WASH, FX].forEach(clear);
  drawPage(t);
  if (t > 17.5) bulbs(BG.f, FX, t);
  drawCast(t);
  const washing = t > BANDS[0].t0;
  if (washing) drawWash(WASH, t);
  // the question: written in white wax as the camera pulls back, invisible until the night wash comes
  if (t > 22.7) {
    const L1 = 'Why should making memories', L2 = 'mean leaving someone behind?';
    const g = TXT.g; g.save(); g.font = '700 100px Gaegu'; const qw = Math.max(g.measureText(L1).width, g.measureText(L2).width); g.restore();
    const qs = 100 * 2700 / qw, rv = pr(t, 22.7, 23.7) * 2;
    for (const sd of [0, 5]) {   // two passes of wax so the letters come out solid
      text(TXT, L1, sx(1600), sy(840), { size: qs * CAM.s, font: 'Gaegu', weight: 700, col: K.white, p: 1, seed: 77 + sd, stroke: 6, boil: 0.5, reveal: clamp(rv) });
      text(TXT, L2, sx(1600), sy(840 + qs * 1.08), { size: qs * CAM.s, font: 'Gaegu', weight: 700, col: K.white, p: 1, seed: 91 + sd, stroke: 6, boil: 0.5, reveal: clamp(rv - 1) });
    }
  }
  // under the wash every drawing sinks into the dark, so only the question is left
  const gain = 1 - pr(t, 24.4, 26.0);
  comp.paperCam(CAM.x * 0.6, CAM.y * 0.6, CAM.s / 0.6);
  comp.begin();
  comp.crayon(BG.f.c, { gain }); comp.crayon(BG.l.c, { gain });
  const go = [hash(BOIL.step) * 300, hash(BOIL.step + 7) * 300];
  if (gain > 0.999) comp.knock(CH.k.c);
  comp.crayon(CH.f.c, { goff: go, gain }); comp.crayon(CH.l.c, { goff: go, gain });
  comp.crayon(FX.c, { goff: go, gain });
  comp.crayon(TXT.c);
  if (washing) comp.wash(WASH.c, { color: [0.07, 0.085, 0.24] });
  comp.finish({ vig: 0.3 });
}
