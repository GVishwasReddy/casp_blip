// Renders tools/walk/out/{walk,keys}.mp4 (16:9) and {walk,keys}-tall.mp4 (9:16). Needs `npm run dev` on :5173 and ffmpeg.
//   node tools/walk/render.mjs                      3D walker only
//   node tools/walk/render.mjs wide.mp4 [tall.mp4]  your AI/filmed clip, dissolving into the 3D push-in
//   node tools/walk/render.mjs --stills             a few frames to tools/walk/out for checking
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { WIDE, TALL } from '../../src/walk-frac.js';

const FPS = 30, SECONDS = 8, N = FPS * SECONDS;
const CUT = 5.4, X = 0.7; // where the supplied clip dissolves into the 3D push-in
const args = process.argv.slice(2);
const stills = args[0] === '--stills';
const clips = stills ? [] : args;
mkdirSync('tools/walk/out', { recursive: true });

const ffmpeg = (a, stdin) => spawn('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: [stdin ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
const done = async (p) => { const [code] = await once(p, 'close'); if (code) throw new Error(`ffmpeg exited ${code}`); };
// short GOP so scroll scrubbing can seek to any frame without stutter
const ENC = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-g', '2', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-movflags', '+faststart', '-an'];
const RGB = 'scale=out_color_matrix=bt709:out_range=tv';

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.on('pageerror', (e) => { throw e; });
await page.routeWebSocket(/./, () => {}); // no Vite reloads when someone edits the site mid-render
const SHOTS = [['walk', WIDE, clips[0]], ['walk-tall', TALL, clips[1] || clips[0]], ['keys', WIDE, null, '&keys'], ['keys-tall', TALL, null, '&keys']];
for (const [name, [w, h], clip, query = ''] of SHOTS) {
  await page.goto(`http://localhost:5173/tools/walk/render.html?w=${w}&h=${h}${query}`);
  await page.waitForFunction(() => window.ready);
  const frame = async (i) => Buffer.from(await page.evaluate((u) => window.renderFrame(u), i / (N - 1)), 'base64');
  if (stills) {
    for (const i of [0, 60, 120, 165, 195, N - 1]) writeFileSync(`tools/walk/out/${name}-${i}.png`, await frame(i));
    continue;
  }
  const file = `tools/walk/out/${name}.mp4`; // moved to public/videos once the page is built
  const render = clip ? `tools/walk/out/${name}-3d.mp4` : file;
  const enc = ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-vf', RGB, ...ENC, render], true);
  for (let i = 0; i < N; i++) if (!enc.stdin.write(await frame(i))) await once(enc.stdin, 'drain');
  writeFileSync(`tools/walk/out/${name}-last.png`, await frame(N - 1)); // end frame to give a video model
  enc.stdin.end();
  await done(enc);
  if (clip) {
    const fit = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,fps=${FPS}`;
    await done(ffmpeg(['-i', clip, '-i', render, '-filter_complex',
      `[0:v]${fit},tpad=stop_mode=clone:stop_duration=${SECONDS},trim=0:${CUT + X},setpts=PTS-STARTPTS,settb=AVTB,format=yuv420p[a];` +
      `[1:v]trim=${CUT}:${SECONDS},setpts=PTS-STARTPTS,settb=AVTB,fps=${FPS},format=yuv420p[b];` +
      `[a][b]xfade=transition=fade:duration=${X}:offset=${CUT}`, ...ENC, file]));
    rmSync(render);
  }
  console.log('wrote', file);
}
await browser.close();
