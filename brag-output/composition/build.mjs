import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const mark = fs.readFileSync(path.join(dir, 'assets/inclusiwe-mark.svg'), 'utf8');
const markPaths = [...mark.matchAll(/<path\b[^>]*\/>/g)].map(m => m[0]);
if (markPaths.length !== 8) throw new Error('Expected the supplied mark to contain four pairs of paths.');
const lockup = fs.readFileSync(path.join(dir, 'assets/inclusiwe-lockup.svg'), 'utf8');
const lockupBody = lockup.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
for (const [name, box] of Object.entries({ name: '356 54 634.5 115', rule: '356 175 634.5 6', tagline: '356 192 634.5 49' })) {
  fs.writeFileSync(path.join(dir, `assets/lockup-${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${lockupBody}</svg>`);
}

const panels = [
  { id: 'ahma', x: 155, y: 256, w: 785, h: 333, qx: 0, qy: 0, dx: -64, dy: -64, rz: -7, rx: 12 },
  { id: 'child', x: 984, y: 256, w: 785, h: 333, qx: 156.5, qy: 0, dx: 64, dy: -64, rz: 7, rx: 12 },
  { id: 'mei', x: 155, y: 624, w: 785, h: 335, qx: 0, qy: 156.5, dx: -64, dy: 64, rz: 5, rx: -12 },
  { id: 'sara', x: 984, y: 624, w: 785, h: 335, qx: 156.5, qy: 156.5, dx: 64, dy: 64, rz: -5, rx: -12 },
];

const tiles = panels.map((p, i) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.qx} ${p.qy} 143.5 143.5">${markPaths.slice(i * 2, i * 2 + 2).join('')}</svg>`;
  fs.writeFileSync(path.join(dir, `assets/quadrant-${i}.svg`), svg);
  const bx = p.x / (1920 - p.w) * 100;
  const by = p.y / (1080 - p.h) * 100;
  return `<div id="tile-${i}" class="tile" data-layout-allow-overflow data-layout-ignore>
    <div class="face front" style="background-size:${1920 / p.w * 100}% ${1080 / p.h * 100}%;background-position:${bx}% ${by}%"></div>
    <div id="back-${i}" class="face back"><img src="assets/quadrant-${i}.svg" alt="" /></div>
  </div>`;
}).join('\n');

const sounds = [
  { id: 'paper-lift', src: 'paper.ogg', t: 0.56, dur: 0.60, gain: 0.24 },
  { id: 'seat-0', src: 'seat.ogg', t: 3.65, dur: 0.18, gain: 0.32 },
  { id: 'seat-1', src: 'seat.ogg', t: 3.77, dur: 0.18, gain: 0.30 },
  { id: 'seat-2', src: 'seat.ogg', t: 3.89, dur: 0.18, gain: 0.30 },
  { id: 'seat-3', src: 'seat.ogg', t: 4.01, dur: 0.18, gain: 0.32 },
  { id: 'completion', src: 'complete.ogg', t: 4.39, dur: 1.48, gain: 0.18 },
  { id: 'paper-dock', src: 'paper.ogg', t: 4.60, dur: 0.60, gain: 0.13 },
].map(s => `<audio id="${s.id}" src="assets/sfx/${s.src}" data-start="${s.t}" data-duration="${s.dur}" data-track-index="${20 + Math.round(s.t * 100)}" data-volume="${s.gain}"></audio>`).join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=1920, height=1080" />
  <title>InclusiWE: four stories, one invitation</title>
  <script src="assets/gsap.min.js"></script>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #F6F1E5; }
    #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; background: #F6F1E5; }
    #opening { position: absolute; inset: 0; width: 1920px; height: 1080px; }
    #paper { position: absolute; inset: 0; background: #F6F1E5; }
    #stage { position: absolute; inset: 0; perspective: 2200px; perspective-origin: 50% 50%; }
    #assembly { position: absolute; left: 630px; top: 210px; width: 660px; height: 660px; transform-style: preserve-3d; }
    .tile { position: absolute; left: 0; top: 0; transform-style: preserve-3d; }
    .face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
    .front { background-image: url('assets/opening-tableau.jpg'); border-radius: 3px; }
    .back { transform: rotateY(180deg); }
    .back img { display: block; width: 100%; height: 100%; }
    .crop { position: absolute; overflow: hidden; }
    .crop img { display: block; width: 100%; height: 100%; }
    #name { left: 774.666667px; top: 402px; width: 846px; height: 153.333333px; }
    #rule { left: 774.666667px; top: 563.333333px; width: 846px; height: 8px; }
    #tagline { left: 774.666667px; top: 586px; width: 846px; height: 65.333333px; }
  </style>
</head>
<body>
  <main id="root" data-composition-id="main" data-start="0" data-duration="10" data-width="1920" data-height="1080" aria-label="Four story panels assemble into the InclusiWE logo">
    <img id="opening" src="assets/opening-tableau.jpg" alt="The four illustrated people from the opening invitation" />
    <div id="paper" aria-hidden="true"></div>
    <div id="stage"><div id="assembly">${tiles}</div></div>
    <div id="name" class="crop" aria-label="InclusiWE"><img src="assets/lockup-name.svg" alt="" /></div>
    <div id="rule" class="crop" aria-hidden="true"><img src="assets/lockup-rule.svg" alt="" /></div>
    <div id="tagline" class="crop" aria-label="Everyone deserves memories"><img src="assets/lockup-tagline.svg" alt="" /></div>
    <audio id="music" src="assets/music/music.mp3" data-start="0" data-duration="10" data-track-index="10" data-volume="1" data-automation="{&quot;version&quot;:1,&quot;lanes&quot;:[{&quot;target&quot;:&quot;volume&quot;,&quot;points&quot;:[{&quot;t&quot;:0,&quot;v&quot;:0},{&quot;t&quot;:1.1,&quot;v&quot;:0.14},{&quot;t&quot;:7.8,&quot;v&quot;:0.14},{&quot;t&quot;:10,&quot;v&quot;:0}]}]}"></audio>
    ${sounds}
    <audio id="voiceover" src="assets/voiceover.wav" data-start="3.9" data-duration="5.099" data-track-index="1000" data-volume="1"></audio>
  </main>
  <script>
    const panels = ${JSON.stringify(panels)};
    const tl = gsap.timeline({ paused: true });
    gsap.set('#paper', { clipPath: 'inset(100% 0% 0% 0%)' });
    gsap.set('#assembly', { transformOrigin: '0% 0%' });
    gsap.set(['#name', '#tagline'], { clipPath: 'inset(0% 100% 0% 0%)' });
    gsap.set('#rule', { scaleX: 0, transformOrigin: '0% 50%' });

    panels.forEach((p, i) => {
      const el = '#tile-' + i;
      const startX = p.x - 630;
      const startY = p.y - 210;
      const targetX = p.qx * 2.2;
      const targetY = p.qy * 2.2;
      gsap.set(el, { x: startX, y: startY, z: 0, width: p.w, height: p.h, rotationX: 0, rotationY: 0, rotationZ: 0, transformOrigin: '50% 50%', boxShadow: '0px 0px 0px rgba(11,66,51,0)' });
      tl.to(el, { y: startY - 28, z: 95, rotationX: p.rx, rotationZ: p.rz, boxShadow: '0px 30px 44px rgba(11,66,51,0.16)', duration: 0.60, ease: 'power2.inOut' }, 0.56 + i * 0.065);
      tl.to(el, { x: targetX + p.dx, y: targetY + p.dy, z: 0, width: 315.7, height: 315.7, rotationX: 0, rotationY: 180, rotationZ: 0, boxShadow: '0px 0px 0px rgba(11,66,51,0)', duration: 1.50, ease: 'power3.inOut' }, 1.38 + i * 0.11);
      tl.to(el, { x: targetX, y: targetY, duration: 0.44, ease: 'power3.out' }, 3.65 + i * 0.12);
    });

    tl.to('#paper', { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.05, ease: 'power3.inOut' }, 0.72);
    // beat-locked: final quadrant seats at 4.45s, near the bundled music cue at 4.39s.
    tl.to('#assembly', { x: -330, y: 120, scale: 400 / 660, duration: 1.18, ease: 'power3.inOut' }, 4.60);
    tl.to('#name', { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.95, ease: 'power3.out' }, 5.15);
    tl.to('#rule', { scaleX: 1, duration: 0.55, ease: 'power3.inOut' }, 6.15);
    tl.to('#tagline', { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.80, ease: 'power3.out' }, 6.50);
    window.__timelines["main"] = tl;
    // <seams:auto>
    // </seams:auto>
    tl.seek(0);
  </script>
</body>
</html>`;
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('Built the 10-second composition using the original four logo quadrants.');
