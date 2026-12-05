// Builds the HyperFrames caption composition (index.html) and cues.json from the Whisper word timings.
import fs from 'node:fs'; import path from 'node:path';
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.join(HERE, '..');
const words = JSON.parse(fs.readFileSync(path.join(ROOT, 'voices/words.json'), 'utf8'));
const LINES = [
  ['l01_friend', 0.4, 1.997, 'Saturday lunch? Everyone coming?'], ['l02_grandchild', 3.4, 1.506, 'There are steps, Ah Ma.'],
  ['l03_ahma', 5.8, 1.934, 'Go on. Send me pictures.'], ['l04_child', 9.4, 0.851, 'Will it be loud?'],
  ['l05_mei', 13.2, 2.419, 'Has anyone checked what I can eat?'], ['l06_friend', 15.8, 0.815, "I'm not sure."],
  ['l07_sara', 18.0, 1.489, 'Do they use flashing lights?'], ['l08_friend', 20.6, 0.77, "We don't know."],
  ['l09_narrator', 24.6, 3.339, 'Why should making memories mean leaving someone behind?'],
];
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const cues = [], srt = [];
LINES.forEach(([id, t, d, text], i) => {
  const W = words[id], shown = text.split(' ');
  const wt = shown.map((_, k) => +(t + Math.max(0, W[Math.floor(k * W.length / shown.length)][1])).toFixed(3));
  const t0 = +(t - 0.1).toFixed(3); let t1 = Math.max(t0 + 1.8, t + d + 0.6);
  const nx = LINES[i + 1]; if (nx) t1 = Math.min(t1, nx[1] - 0.15);
  if (id === 'l09_narrator') t1 = 29.9;
  srt.push({ t0, t1: +t1.toFixed(3), text });
  if (id !== 'l09_narrator') cues.push({ id, t0, t1: +t1.toFixed(3), text, words: shown, wt });   // the narrator's line is the wax-resist text on the page
});
fs.writeFileSync(path.join(ROOT, 'cues.json'), JSON.stringify(srt, null, 1));
const blob = (k) => { let s = ''; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, px = Math.cos(a), py = Math.sin(a); const sq = Math.pow(Math.abs(px), 0.28) * Math.sign(px); const n = 1 + 0.05 * Math.sin(a * 7 + k) + 0.03 * Math.sin(a * 17 + k * 2); s += (i ? 'L' : 'M') + (50 + sq * 49 * n).toFixed(2) + ' ' + (50 + py * 46 * n).toFixed(2); } return s + 'Z'; };
const cueHtml = cues.map((c, i) => `      <div id="cap-${i}" class="clip cap" data-start="${c.t0}" data-duration="${(c.t1 - c.t0).toFixed(3)}" data-track-index="2">
        <div class="patch"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${blob(i + 1)}"/></svg>
          <p>${c.words.map((w, k) => `<span class="w" style="--r:${((hash(i * 31 + k) - 0.5) * 5).toFixed(2)}deg;--y:${((hash(i * 17 + k * 3) - 0.5) * 5).toFixed(1)}px">${w.replace(/'/g, '&#8217;')}</span>`).join(' ')}</p></div>
      </div>`).join('\n');
const tw = cues.map((c, i) => c.wt.map((t, k) => `tl.fromTo("#cap-${i} .w:nth-child(${k + 1})", { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.14, ease: "power1.out" }, ${(Math.max(c.t0 + 0.02, Math.min(t, c.t0 + 0.35 * (k + 1) / c.words.length + 0.6))).toFixed(3)});`).join('\n      ')).join('\n      ');
const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>InclusiWE: the invitations (captions)</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      @font-face { font-family: "Patrick Hand"; src: url(fonts/patrickhand_PatrickHand-Regular.ttf); font-display: block; }
      body { margin: 0; background: #000; }
      #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; }
      #film { position: absolute; inset: 0; width: 1920px; height: 1080px; object-fit: cover; }
      .cap { position: absolute; left: 0; right: 0; bottom: 34px; height: 104px; display: flex; justify-content: center; align-items: center; }
      .patch { position: relative; padding: 0 56px; height: 92px; display: flex; align-items: center; }
      .patch svg { position: absolute; inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 0 1px rgba(45,50,99,0.12)); }
      .patch path { fill: #f3eee2; }
      .patch p { position: relative; margin: 0; font: 400 54px/1 "Patrick Hand", sans-serif; color: #2d3263; white-space: nowrap; }
      .w { display: inline-block; transform: translateY(var(--y)) rotate(var(--r)); }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="1920" data-height="1080" data-duration="30">
      <video id="film" src="film.mp4" data-start="0" data-duration="30" data-track-index="0" muted playsinline></video>
${cueHtml}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      ${tw}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(HERE, 'index.html'), html);
console.log('cues', cues.length, 'srt', srt.length);
