import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.dirname(fileURLToPath(import.meta.url));
const out = path.dirname(project);
const master = path.join(out, 'logo-master-v2.mp4');
const final = path.join(out, 'inclusiwe-logo-reveal-v2.mp4');
execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', '1', '-i', master, '-t', '9', '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', final]);
fs.copyFileSync(final, path.join(out, 'inclusiwe-logo-reveal.mp4'));
fs.copyFileSync(final, path.join(out, 'brag.mp4'));
execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', '7.2', '-i', final, '-frames:v', '1', '-q:v', '2', path.join(out, 'brag.jpg')]);
execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', final, '-vf', "select='eq(n,0)+eq(n,21)+eq(n,39)+eq(n,72)+eq(n,144)+eq(n,219)',scale=640:360,tile=3x2", '-frames:v', '1', '-q:v', '2', path.join(out, 'contact-sheet.jpg')]);
console.log('Exported seconds 1 through 10 as the revised nine-second clip.');
