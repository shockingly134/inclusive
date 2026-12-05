// InclusiWE: how it works — 0:40 to 3:00 of the film.
//
// Every scene keeps a framed slot for a live app recording. To drop one in,
// put the file in assets/demo/ and write its path next to the scene's key in
// DEMO below. The slot then plays the clip, stretched or squeezed to the
// scene's length (speed: 'fit'). Leave a key empty and the slot shows a
// labelled placeholder with the master timecode and the capture to record.

const DEMO = {
  hybrid: '',   // e.g. 'assets/demo/hybrid.mp4'
  plan: '',
  evidence: '',
  fixes: '',
  rank: '',
  reviews: '',
  tests: '',
  close: '',
};

const FILM_OFFSET = 40; // this video starts at 0:40 of the master film

const INK = '#0B4233';
const FOREST = '#074C37';
const TEAL = '#126F76';
const SAFFRON = '#DA8C26';

const fs = (u, k) => Math.max(26, u * k);

const mmss = (t) => {
  const m = Math.floor(t / 60);
  const sec = Math.round(t - m * 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

// Two columns: the demo slot on the left, the explanation on the right.
function frame(s, slotShare = 0.56) {
  const { left, top, w, h } = s.safe;
  const u = Math.min(w, h) / 100;
  const slotW = w * slotShare;
  const slotH = Math.min(h * 0.9, slotW * 0.625);
  const slot = { x: left + slotW / 2, y: top + h / 2, w: slotW, h: slotH };
  const gap = w * 0.045;
  const rx = left + slotW + gap;
  const rw = w - slotW - gap;
  return { u, slot, rx, rw, rcx: rx + rw / 2, top, h, w, left };
}

function kicker(s, n, label, x, y, u) {
  s.text(`${n}  ${label}`, { x, y, align: 'left', size: fs(u, 3), weight: 600, color: TEAL, at: s.T - s.t === 0 ? -1 : 0 });
}

function demoSlot(s, key, box, capture, opts = {}) {
  const at = opts.at ?? (s.T - s.t === 0 ? -1 : 0);
  const out = opts.out;
  const src = DEMO[key];
  if (src) {
    return s.clip(src, { x: box.x, y: box.y, w: box.w, h: box.h, fit: 'cover', frame: 'browser', url: 'InclusiWE', speed: 'fit', at, out });
  }
  const { u } = frame(s);
  const start = FILM_OFFSET + (s.T - s.t);
  const tc = `${mmss(start)} – ${mmss(start + s.dur)}`;
  s.draw({ x: box.x, y: box.y, at, out, enter: 'fade', dur: 0.5, box: { x: 0, y: 0, w: box.w, h: box.h } }, (ctx) => {
    const W = box.w;
    const H = box.h;
    const r = 18;
    const bar = Math.max(36, H * 0.07);
    ctx.beginPath();
    ctx.roundRect(-W / 2, -H / 2, W, H, r);
    ctx.fillStyle = 'rgba(11, 66, 51, 0.045)';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(11, 66, 51, 0.07)';
    ctx.fillRect(-W / 2, -H / 2, W, bar);
    ctx.restore();
    [0, 1, 2].forEach((i) => {
      ctx.beginPath();
      ctx.arc(-W / 2 + 26 + i * 22, -H / 2 + bar / 2, 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(11, 66, 51, 0.22)';
      ctx.fill();
    });
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(18, 111, 118, 0.6)';
    ctx.beginPath();
    ctx.roundRect(-W / 2, -H / 2, W, H, r);
    ctx.stroke();
  });
  s.icon('clapperboard', { x: box.x, y: box.y - box.h * 0.15, size: fs(u, 8), color: TEAL, at, out, overlap: true, sfx: false });
  s.text('Live demo goes here', { x: box.x, y: box.y + box.h * 0.04, size: fs(u, 4.4), weight: 700, color: INK, at, out, overlap: true });
  s.text(capture, { x: box.x, y: box.y + box.h * 0.15, size: fs(u, 2.9), color: 'muted', maxWidth: box.w * 0.8, at, out, overlap: true });
  s.text(`${tc}   ·   assets/demo/${key}.mp4`, { x: box.x, y: box.y + box.h * 0.32, size: fs(u, 2.2), font: 'mono', color: TEAL, at, out, overlap: true });
  return box;
}

export default {
  // 0:40 – 1:04
  hybrid(s) {
    const { u, slot, rx, rw, rcx, top, h } = frame(s);
    demoSlot(s, 'hybrid', slot, 'Describe a companion in plain words, watch the needs appear, then open "What Left Your Device"');
    kicker(s, '01', 'Hybrid inference', rx, top + h * 0.04, u);

    const bw = rw * 0.92;
    s.box('Gemini Nano, on device\nprivate notes, family summary', { id: 'dev', x: rcx, y: top + h * 0.22, w: bw, size: fs(u, 3.4), icon: 'smartphone', color: FOREST, at: '#nano' });
    s.box('Gemini 2.5 Flash, in the cloud\nvenue text, photos, video', { id: 'cloud', x: rcx, y: top + h * 0.82, w: bw, size: fs(u, 3.4), icon: 'cloud', color: TEAL, at: '#flash' });
    s.box('Server\nevidence gate  ·  scoring', { id: 'srv', x: rcx, y: top + h * 0.52, w: bw, size: fs(u, 3.2), icon: 'server', color: INK, at: '#strip' });
    s.arrow('dev', 'srv', { label: 'needs only, no names', labelSide: 'right', labelFont: 'body', labelSize: fs(u, 2.4), at: '#strip' });
    s.arrow('srv', 'cloud', { at: 'requirements' });
    s.annotate('srv', { type: 'box', color: TEAL, at: '#server', out: '#fail' });

    s.text('Private task + cloud source = *blocked*', {
      x: slot.x, y: slot.y + slot.h / 2 + u * 4.5, size: fs(u, 3), weight: 600, color: INK, mark: SAFFRON, at: '#fail', overlap: true,
    });
    s.icon('lock', { x: slot.x - u * 30, y: slot.y + slot.h / 2 + u * 4.5, size: fs(u, 3.6), color: SAFFRON, at: '#fail', overlap: true });
  },

  // 1:04 – 1:18
  plan(s) {
    const { u, slot, rx, rw, top, h } = frame(s);
    demoSlot(s, 'plan', slot, 'Pick companions, set date, transport and budget, search one venue, press Vet a place');
    kicker(s, '02', 'Plan an outing', rx, top + h * 0.04, u);

    const steps = [
      { t: 'Who', icon: 'users', at: '#who' },
      { t: 'Journey', icon: 'route', at: '#journey' },
      { t: 'One place', icon: 'map-pin', at: '#vet' },
    ];
    const xs = s.row(3, { width: rw * 0.84, x: rx + rw / 2 });
    steps.forEach((st, i) => {
      s.box(st.t, { id: `st${i}`, x: xs[i], y: top + h * 0.2, size: fs(u, 2.8), icon: st.icon, color: TEAL, at: st.at });
      if (i) s.arrow(`st${i - 1}`, `st${i}`, { at: st.at, gap: 6 });
    });

    s.text('Checking for this group', { x: rx, y: top + h * 0.38, align: 'left', size: fs(u, 2.6), color: 'muted', at: '#c1' });
    s.list([
      { text: 'Step-free entry', at: '#c1', icon: 'accessibility' },
      { text: 'Quieter surroundings', at: '#c2', icon: 'volume-1' },
      { text: 'Rest stops', at: '#c3', icon: 'armchair' },
    ], { x: rx, y: top + h * 0.44, width: rw, size: fs(u, 3.6), bulletColor: FOREST });

    s.box('Medical diet details: ask the venue directly', {
      x: rx + rw / 2, y: top + h * 0.88, w: rw, size: fs(u, 2.7), icon: 'message-circle-question', color: SAFFRON, at: '#diet',
    });
  },

  // 1:18 – 1:39
  evidence(s) {
    const { u, slot, rx, rw, top, h } = frame(s);
    demoSlot(s, 'evidence', slot, 'Open the result, then one observation: the photo region it came from and the video timestamp');
    kicker(s, '03', 'Evidence you can open', rx, top + h * 0.04, u);

    s.list([
      { text: 'Google Places: venue details', at: '#places', icon: 'map-pin' },
      { text: 'Routes: the MRT approach', at: '#routes', icon: 'train-front' },
      { text: 'Gemini: observations from reviews, photos, video', at: '#gemini', icon: 'scan-search' },
    ], { x: rx, y: top + h * 0.13, width: rw, size: fs(u, 3), bulletColor: TEAL });

    s.text('Server gate', { x: rx, y: top + h * 0.56, align: 'left', size: fs(u, 3.2), weight: 700, color: INK, at: '#gate' });
    s.list([
      { text: 'Quote found word for word in its source', at: 'quotes', icon: 'quote' },
      { text: 'Photo region and video timestamp valid', at: 'media', icon: 'shield-check' },
      { text: 'Fails? Dropped, never repaired', at: 'references', icon: 'x' },
    ], { x: rx, y: top + h * 0.63, width: rw, size: fs(u, 2.6), bulletColor: FOREST, card: false });

    s.box('No evidence = Unknown, shown', { x: rx + rw / 2, y: top + h * 0.93, w: rw, size: fs(u, 2.8), icon: 'circle-help', color: SAFFRON, at: '#unknown' });

    s.text('photo region  ·  video timestamp', {
      x: slot.x, y: slot.y + slot.h / 2 + u * 4.5, size: fs(u, 2.6), color: TEAL, weight: 600, at: '#open', overlap: true,
    });
  },

  // 1:39 – 1:57 — editorial, no recording needed
  engine(s) {
    const { left, top, w, h } = s.safe;
    const u = Math.min(w, h) / 100;
    s.camera([]);
    kicker(s, '04', 'The scoring engine', left, top + h * 0.03, u);

    // Matrix: needs × sources (illustrative)
    const needs = ['Step-free entry', 'Quieter surroundings', 'Rest stops'];
    const sources = ['Photo', 'Review', 'Video'];
    const marks = [
      ['check', 'check', 'circle-help'],
      ['circle-help', 'check', 'circle-help'],
      ['check', 'circle-help', 'x'],
    ];
    const colX = (j) => s.cx - w * 0.02 + j * w * 0.14;
    const rowY = (i) => top + h * 0.38 + i * h * 0.15;
    const out = '#formula';
    sources.forEach((src, j) => s.text(src, { x: colX(j), y: top + h * 0.24, size: fs(u, 3), color: 'muted', at: '#matrix', out }));
    needs.forEach((need, i) => {
      s.text(need, { x: colX(0) - w * 0.1, y: rowY(i), align: 'right', size: fs(u, 3.4), weight: 600, color: INK, at: 0.5 + i * 0.4, out });
      marks[i].forEach((m, j) => {
        const color = m === 'check' ? FOREST : m === 'x' ? SAFFRON : 'muted';
        s.icon(m, { x: colX(j), y: rowY(i), size: fs(u, 5), color, bg: 'circle', at: 1 + i * 0.4 + j * 0.15, out, sfx: i + j === 0 });
      });
    });
    s.text('Illustrative matrix', { x: s.cx, y: top + h * 0.9, size: fs(u, 2.2), color: 'muted', at: 2, out });

    // Formula
    s.math(String.raw`\text{score} = 0.55\,V + 0.25\,J + 0.10\,B + 0.10\,E`, { x: s.cx, y: top + h * 0.15, size: fs(u, 6), color: INK, at: '#formula' });
    s.text('V venue fit  ·  J journey  ·  B budget  ·  E evidence confidence', { x: s.cx, y: top + h * 0.27, size: fs(u, 2.6), color: 'muted', at: 'journey' });

    // Tier weights
    const lx = left + w * 0.25;
    const rxx = left + w * 0.75;
    s.text('Need weights', { x: lx, y: top + h * 0.4, size: fs(u, 3), weight: 700, color: INK, at: '#tiers' });
    s.bars([
      { label: 'Critical', value: 5.0, color: FOREST },
      { label: 'Must', value: 3.0, color: TEAL },
      { label: 'Prefer', value: 1.2, color: '#8CCBCD' },
    ], { x: lx, y: top + h * 0.7, w: w * 0.32, h: h * 0.38, format: (v) => v.toFixed(1), at: '#tiers' });

    // Barrier multiplier
    s.text('Critical barrier multiplier', { x: rxx, y: top + h * 0.4, size: fs(u, 3), weight: 700, color: INK, at: '#barrier' });
    s.bars([
      { label: 'None', value: 100, color: TEAL },
      { label: '1', value: 45, color: SAFFRON },
      { label: '2 or more', value: 25, color: SAFFRON },
    ], { x: rxx, y: top + h * 0.7, w: w * 0.32, h: h * 0.38, format: (v) => `${Math.round(v)}%`, at: 'barrier' });

    s.text('Older evidence weighs less. Evidence from the planned time weighs 1.5×.', {
      x: s.cx, y: top + h * 0.97, size: fs(u, 2.6), color: 'muted', at: '#age',
    });
  },

  // 1:57 – 2:15
  fixes(s) {
    const { u, slot, rx, rw, top, h } = frame(s);
    demoSlot(s, 'fixes', slot, 'Open the suggested fixes, press Apply Fix & Re-Score, show the score change and the open checks');
    kicker(s, '05', 'Fix and re-score', rx, top + h * 0.04, u);

    s.list([
      { text: 'Shift the visit time', icon: 'clock' },
      { text: 'Switch transport', icon: 'car' },
      { text: 'Use another entrance', icon: 'door-open' },
      { text: 'Ask the venue ahead', icon: 'phone' },
      { text: 'Change length or budget', icon: 'wallet' },
    ], { x: rx, y: top + h * 0.13, width: rw, size: fs(u, 2.9), bulletColor: TEAL, at: '#suggest', stagger: 0.45 });

    s.box('Re-scored by the same engine: the change is exact', {
      x: rx + rw / 2, y: top + h * 0.7, w: rw, size: fs(u, 2.7), icon: 'refresh-cw', color: TEAL, at: '#apply',
    });
    s.text('✓ What helped', { x: rx, y: top + h * 0.86, align: 'left', size: fs(u, 3), weight: 600, color: FOREST, at: '#helped' });
    s.text('? Still to check', { x: rx + rw * 0.52, y: top + h * 0.86, align: 'left', size: fs(u, 3), weight: 600, color: "#9a621a", at: '#check' });
  },

  // 2:15 – 2:28
  rank(s) {
    const { u, slot, rx, rw, top, h } = frame(s);
    demoSlot(s, 'rank', slot, 'Run Find and Rank, scroll the ranked list, open one score explanation');
    kicker(s, '06', 'Find and Rank', rx, top + h * 0.04, u);

    s.text('Same rules for every candidate, ranked by', { x: rx, y: top + h * 0.14, align: 'left', size: fs(u, 2.6), color: 'muted', maxWidth: rw, at: '#alts' });
    s.list([
      'Final score',
      'Fewer critical barriers',
      'Fewer essential barriers',
      'Better journey',
      'Stronger evidence',
    ], { x: rx, y: top + h * 0.22, width: rw, size: fs(u, 3), bullet: 'number', bulletColor: TEAL, at: 'alternatives', stagger: 0.5 });

    s.box('Every result shows why it scored', { x: rx + rw / 2, y: top + h * 0.9, w: rw, size: fs(u, 2.8), icon: 'list-checks', color: FOREST, at: '#explain' });
  },

  // 2:28 – 2:41
  reviews(s) {
    const { u, slot, rx, rw, top, h } = frame(s);
    demoSlot(s, 'reviews', slot, 'Reviews tab: add a dated check with a photo, then show a later Vet a place reusing it');
    kicker(s, '07', 'Learn and share', rx, top + h * 0.04, u);

    const cx1 = rx + rw * 0.25;
    const cx2 = rx + rw * 0.75;
    const y1 = top + h * 0.3;
    const y2 = top + h * 0.72;
    s.box('Visit', { id: 'v', x: cx1, y: y1, size: fs(u, 3), icon: 'footprints', color: TEAL, at: '#after' });
    s.box('Share', { id: 'sh', x: cx2, y: y1, size: fs(u, 3), icon: 'message-square', color: TEAL, at: 'share' });
    s.box('Community cache', { id: 'cc', x: cx2, y: y2, size: fs(u, 3), icon: 'database', color: FOREST, at: '#cache' });
    s.box('Next family', { id: 'nf', x: cx1, y: y2, size: fs(u, 3), icon: 'users', color: FOREST, at: '#next' });
    s.arrow('v', 'sh', { at: 'share' });
    s.arrow('sh', 'cc', { at: '#cache' });
    s.arrow('cc', 'nf', { at: '#next' });
    s.arrow('nf', 'v', { at: 'learned', dashed: true });

    const icons = ['type', 'mic', 'camera', 'video'];
    const xs = s.row(4, { width: rw * 0.6, x: cx2 });
    icons.forEach((ic, i) => s.icon(ic, { x: xs[i], y: top + h * 0.47, size: fs(u, 3.6), color: 'muted', at: s.cue('text') + i * 0.3, sfx: i === 0 }));
    s.text('every observation keeps its date', { x: rx + rw / 2, y: top + h * 0.92, size: fs(u, 2.5), color: 'muted', at: 'dated' });
  },

  // 2:41 – 2:51
  tests(s) {
    const { u, slot, rx, rw, rcx, top, h } = frame(s);
    demoSlot(s, 'tests', slot, 'Terminal: npm test, ending on 8 files, 67 tests passed');
    kicker(s, '08', 'Tested where it matters', rx, top + h * 0.04, u);

    s.list([
      { text: 'Cloud answer to a private task: blocked', at: '#t1', icon: 'shield-check' },
      { text: 'Quote not in its source: rejected', at: '#t2', icon: 'shield-check' },
      { text: 'No evidence: stays unknown', at: '#t3', icon: 'shield-check' },
    ], { x: rx, y: top + h * 0.14, width: rw, size: fs(u, 2.8), bulletColor: FOREST });

    s.number(67, { x: rcx, y: top + h * 0.7, size: fs(u, 16), weight: 800, color: FOREST, at: '#pass' });
    s.text('tests passed  ·  8 files', { x: rcx, y: top + h * 0.87, size: fs(u, 3), color: 'muted', at: '#pass' });
  },

  // 2:51 – 3:00
  close(s) {
    const { top, w, h } = s.safe;
    const u = Math.min(w, h) / 100;
    const box = { x: s.cx, y: top + h * 0.46, w: w * 0.62, h: w * 0.62 * 0.5625 };
    demoSlot(s, 'close', box, 'Closing family shot from the opening film', { at: 0, out: '#brand' });
    s.image('assets/inclusiwe-lockup.svg', { x: s.cx, y: top + h * 0.5, w: w * 0.5, shadow: false, at: '#brand' });
  },
};
