import {layer, clear, line, fill, dab, text, ellipse, handCircle, smooth, xf, CAM, BOIL, W, H, sx, sy} from './crayon.js';
import {group, clearGroup, part, tube, curve} from './rig.js';
import {PAL} from './pal.js';
import {clamp,lerp,hash,mulberry,track} from '/core/lib.js';
const K=PAL.crayon,LW=6;const ID=p=>p;
const lo=(seed,draw=1,ex={})=>({w:LW,seed,draw,...ex});
const fo=(col,seed,draw=1,ex={})=>({col,p:.74,gap:9,w:11,ang:.6,seed,draw,over:3,...ex});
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
    const stride = (o.walk || 0) * Math.sin((o.gait || 0) + (sg > 0 ? Math.PI : 0)); const lift = Math.max(0, stride) * .6; const leg = [[sg * 16 * w, hip + 6], [sg * 17 * w + stride, hip / 2], [sg * 18 * w + stride, -16 - lift]];
    part(C, P(tube(curve(leg, 4), 24 * w)), o.child ? skinF : legF, lo(sd + 30 + sg, d));
    part(C, P(ellipse(sg * 20 * w + stride, -6 - lift, 17 * w, 10, 18)), fo(K.brown, sd + 33 + sg, d, { p: 0.85, gap: 5, w: 7 }), lo(sd + 35 + sg, d));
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
  for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI + 0.3 + (o.wheelAngle || 0); ink([[wc[0] + Math.cos(an) * 52, wc[1] + Math.sin(an) * 52], [wc[0] - Math.cos(an) * 52, wc[1] - Math.sin(an) * 52]], sd + 32 + i, 2.5, { p: 0.55 }); }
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


export {person, ahma, rabbit};
