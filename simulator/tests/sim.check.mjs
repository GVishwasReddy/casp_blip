// Uses the simulator the way a person would (real mouse), checks Dot's answers, and saves pictures of its screen.
// node tests/sim.check.mjs <folder holding node_modules/playwright> <output folder> [first of four free ports, 5191]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
const [,, pw, out, first = 5191] = process.argv, root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(pw + '/package.json')('playwright');
const browser = await chromium.launch({ channel: 'msedge' });
const PIC = await (async () => { const p = await browser.newPage(); const b = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); [['rgb(230,30,40)', 80, 0], ['rgb(20,160,80)', 320, 0], ['rgb(30,60,200)', 80, 240], ['rgb(250,210,20)', 320, 240]].forEach(([f, a, b]) => { x.fillStyle = f; x.fillRect(a, b, 240, 240); }); return c.toDataURL().split(',')[1]; }); await p.close(); return Buffer.from(b, 'base64'); })();
let fails = 0; const shots = [];
async function run(port, steps, size = { width: 1440, height: 900 }) {
  const exe = spawn(root + 'build/clasp-dot-sim.exe', [String(port)]);
  const said = await new Promise((r) => exe.stdout.once('data', r)); if (/busy/.test(said)) throw Error(String(said));
  const p = await browser.newPage({ viewport: size }); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/willReadFrequently/.test(m.text()) && errs.push(m.text()));
  await p.goto('http://localhost:' + port); await p.waitForTimeout(5200); // past the power-on animation
  const t = {
    p, S: () => p.evaluate(() => S), w: (ms) => p.waitForTimeout(ms), click: (id) => p.click('#' + id),
    ok: (name, v) => { if (!v) fails++; console.log((v ? 'ok    ' : 'FAIL  ') + name); },
    is: async (name, f, ms = 2500) => { try { await p.waitForFunction(f, null, { timeout: ms, polling: 20 }); t.ok(name, true); } catch { t.ok(name + '  got ' + JSON.stringify({ ...(await t.S()), log: 0 }), false); } },
    shot: async (name) => shots.push([name, await p.evaluate(() => document.getElementById('c').toDataURL())]),
    page: (name) => p.screenshot({ path: `${out}/${name}.png` }),
  };
  await steps(t); t.ok('no page errors ' + errs.join('; '), !errs.length);
  await p.close(); exe.kill();
}
await Promise.all([
  run(+first, async (t) => { // motion with a real mouse
    const b = await t.p.locator('#c').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, m = t.p.mouse;
    await t.shot('idle'); await t.click('pwr'); await t.is('shuts down', () => !S.power && !S.on); await t.w(400); await t.page('sim-off');
    await t.click('pwr'); await t.is('starting up', () => S.boot); const t0 = Date.now();
    for (const ms of [250, 700, 850, 1050, 1450, 1620, 1720, 1950, 2200, 2550, 2880, 3150]) { await t.w(Math.max(0, ms - (Date.now() - t0))); await t.shot('power on ' + ms); }
    await t.is('then the face', () => !S.boot && S.mood === 'idle'); await t.w(1500);
    await m.move(x, y); await m.down(); const s0 = Date.now(); for (let i = 0; i < 14; i++) { await m.move(x + (i % 2 ? 120 : -120), y); await t.w(Math.max(0, (i + 1) * 110 - (Date.now() - s0))); } // by the clock, so a slow PC shakes just as fast
    await m.up(); await t.is('mouse shake makes it dizzy', () => S.mood === 'dizzy'); await t.w(900); await t.shot('dizzy'); await t.page('sim-dizzy'); await t.w(4500);
    await m.click(x, y); await t.w(180); await m.click(x, y); await t.is('two knocks pet it', () => S.mood === 'petted'); await t.w(1600); await t.shot('petted');
    await t.is('sleepy before sleep', () => S.mood === 'sleepy', 12000); await t.w(900); await t.shot('sleepy');
    await t.is('falls asleep', () => !S.on && S.asleep, 6000);
    await m.down(); await m.move(x, y - 90, { steps: 12 }); await t.is('picked up by mouse, wakes', () => S.on && S.mood === 'happy'); await m.up(); await t.w(1300); await t.shot('happy');
    await t.click('press'); await t.w(500); await t.is('clock', () => S.view === 'clock'); await t.shot('clock');
    await t.click('press'); await t.w(500); await t.shot('toys'); await t.click('press'); await t.w(500); await t.shot('no music'); await t.click('press'); await t.is('back to the face', () => S.view === 'face');
    await t.click('hold'); await t.is('hold: do not disturb', () => S.dnd && S.mood === 'cool'); await t.w(1500); await t.shot('do not disturb');
  }),
  run(+first + 1, async (t) => { // phone
    const note = async (app, who, txt) => { await t.p.selectOption('#app', app); await t.p.fill('#who', who); await t.p.fill('#txt', txt); await t.click('nf .w'); };
    await note('WhatsApp', 'Mom', 'are you home? dinner is getting cold and your cousins are here'); await t.is('buzzes', () => S.motor); await t.is('alert', () => S.mood === 'alert'); await t.w(1000); await t.shot('alert'); await t.w(1300); await t.shot('long message');
    await note('Missed call', 'Dad', ''); await t.is('missed call is sad', () => S.mood === 'sad'); await t.w(1200); await t.shot('missed call'); await t.w(1000); await t.shot('2 waiting');
    await t.p.fill('#fav', 'Asha'); await t.p.locator('#fav').blur(); await note('Messages', 'Asha', 'miss you! 😊 | see you at 7'); await t.is('favourite gets hearts', () => S.mood === 'hearts'); await t.w(1200); await t.shot('favourite'); await t.w(1200); await t.shot('emoji and |'); for (const a of ['Gmail', 'Calendar', 'Instagram']) { await note(a, 'Asha K', 'see you at 7'); await t.w(1100); await t.shot(a + ' first'); await t.w(900); await t.shot(a); }
    await t.click('press'); await t.is('press dismisses', () => S.unread === 5); await t.click('hold'); await t.is('hold clears all', () => S.unread === 0);
    await t.click('play'); await t.is('grooves', () => S.mood === 'music'); await t.w(1300); await t.shot('song starts'); await t.is('the record comes up by itself', () => S.view === 'music' && !S.line); await t.w(4200); await t.shot('music'); await t.page('sim-music'); await t.w(1500); await t.shot('music, 1.5 s later');
    await t.click('press'); await t.is('press pauses the phone', () => !playing); await t.w(300); await t.shot('paused'); await t.click('press'); await t.is('and plays', () => playing);
    await t.click('tap'); await t.is('double tap: next song', () => ti === 1); await t.w(4200); await t.shot('next song');
    await t.p.setInputFiles('#file', { name: 'x.png', mimeType: 'image/png', buffer: PIC }); await t.w(4200); await t.shot('own cover');
    const near = await t.p.evaluate(() => { const d = document.getElementById('c').getContext('2d').getImageData(0, 0, 240, 240).data, seen = new Set(); for (let y = 75; y < 165; y++) for (let x = 75; x < 165; x++) if (Math.hypot(x - 119.5, y - 119.5) < 40) { const i = (y * 240 + x) * 4; for (const [n, c] of Object.entries({ red: [230, 30, 40], green: [20, 160, 80], blue: [30, 60, 200], yellow: [250, 210, 20] })) if (c.every((v, k) => Math.abs(v - d[i + k]) < 9)) seen.add(n); } return [...seen]; });
    t.ok('own cover keeps its exact colours: ' + near, near.length === 4); await t.w(200); await t.click('hold'); await t.is('hold: previous song', () => ti === 0);
    await t.click('ble'); await t.is('left behind', () => S.mood === 'sad' && S.motor); await t.w(1500); await t.shot('left behind'); await t.click('ble'); await t.is('found again', () => S.mood === 'wink'); await t.w(1200); await t.shot('found again');
    await t.click('find'); await t.is('find my CLASP', () => S.finding); await t.w(1500); await t.shot('find'); await t.click('press'); await t.is('press stops it', () => !S.finding);
  }),
  run(+first + 2, async (t) => { // power, bad wire, phone-sized page
    await t.page('sim-phone'); await t.click('chg'); await t.is('charging', () => S.mood === 'charge'); await t.w(1200); await t.shot('charging'); await t.click('chg');
    await t.p.locator('#lvl').fill('10'); await t.is('low battery is sleepy', () => S.pct < 20 && S.mood === 'sleepy', 25000); await t.click('tap'); await t.w(6000); await t.shot('low battery');
    await t.click('bad'); let n = 0; for (; n < 5; n++) { await t.click('nf .w'); await t.w(1300); }
    await t.click('bad'); await t.w(1200); const s = await t.S(); console.log(`      bad wire: ${s.unread}/5 arrived, ${s.retries} sent again, ${s.bad} damaged, ${s.dropped} given up`); t.ok('no more than 5 shown, at least 4 arrive', s.unread <= 5 && s.unread >= 4);
  }, { width: 390, height: 844 }),
  run(+first + 3, async (t) => { // toys, the phone, friends and focus
    await t.p.locator('#slp').fill('4'); await t.is('asleep', () => !S.on && S.asleep, 12000); await t.click('pick'); await t.is('greets you', () => /good|late/.test(S.line)); await t.p.locator('#slp').fill('60'); await t.w(1400); await t.shot('first today'); await t.w(3000);
    await t.click('press'); await t.w(3200); await t.shot('clock hint'); await t.click('hold'); await t.is('rings the phone', () => S.ringing && rung); await t.w(900); await t.shot('ringing'); await t.page('sim-ring');
    await t.click('gotit'); await t.is('phone found', () => !S.ringing && S.mood === 'happy' && !rung); await t.w(3300); await t.is('back to the clock', () => S.view === 'clock');
    await t.click('hold'); await t.is('rings again', () => rung); await t.click('pwr'); await t.is('shut down: the phone stops', () => !S.power && !rung && document.getElementById('rings').hidden); await t.click('pwr'); await t.is('starts again', () => S.power && !S.boot && S.on, 6000); await t.click('press'); await t.w(400);
    await t.click('press'); await t.w(300); await t.click('shake'); await t.is('asks', () => /think/.test(S.line)); await t.is('answers', () => S.line && !/think/.test(S.line)); await t.w(1200); await t.shot('answer'); await t.w(4500);
    await t.click('tap'); await t.is('game', () => S.view === 'game'); await t.w(2000); await t.shot('game'); // chase the lowest thing with the arrow keys, for 25 s or until it is over
    const end = Date.now() + 25000; let key = null, best = 0;
    while (Date.now() < end) { const s = await t.p.evaluate(() => { if (S.view !== 'game') return null; const d = document.getElementById('c').getContext('2d').getImageData(0, 0, 240, 240).data, on = (x, y) => d[(y * 240 + x) * 4] > 190; let to = 0; for (let y = 160; y > 62 && !to; y--) for (let x = 50; x < 190; x++) if (on(x, y)) { to = x; break; } let a = 240, b = 0; for (let y = 176; y < 188; y++) for (let x = 20; x < 220; x++) if (on(x, y)) { a = Math.min(a, x); b = Math.max(b, x); } return { d: to ? to - (a + b) / 2 : 0, n: S.score }; });
      if (!s) break; if (best < 4 && s.n >= 4) await t.shot('game, playing'); best = s.n; const k = s.d > 10 ? 'ArrowRight' : s.d < -10 ? 'ArrowLeft' : null; if (k !== key) { if (key) await t.p.keyboard.up(key); if (k) await t.p.keyboard.down(k); key = k; } await t.w(20); }
    if (key) await t.p.keyboard.up(key); t.ok('arrow keys catch things: ' + best, best >= 5); if (await t.p.evaluate(() => S.view === 'game')) await t.click('press'); await t.is('back to the toys', () => S.view === 'toys'); await t.w(4500);
    await t.click('press'); await t.w(400); await t.click('press'); await t.w(400); await t.click('meet'); await t.is('says hi', () => /hi, Riya/.test(S.line)); await t.w(1500); await t.shot('meets a friend'); await t.w(4500);
    const was = await t.S(); await t.click('pwr'); await t.w(300); await t.click('pwr'); await t.w(4000); t.ok('remembers after a power off', (await t.S()).best === was.best && was.best > 0);
    await t.click('flip'); await t.is('face down: focus', () => S.focus && !S.on, 5000); await t.page('sim-focus'); await t.click('nf .w'); await t.w(900); await t.is('stays quiet', () => S.focus && !S.on && S.unread === 1);
    await t.click('flip'); await t.is('picked up again', () => !S.focus && S.on && /back so soon/.test(S.line)); await t.w(1500); await t.shot('focus ended early'); await t.is('then the message', () => S.note, 5000);
  }),
]);
const sheet = await browser.newPage({ viewport: { width: 1260, height: 1900 } });
await sheet.setContent('<body style="margin:0;background:#222;color:#fff;font:13px sans-serif;display:flex;flex-wrap:wrap">' + shots.map(([n, d]) => `<div style="width:210px;text-align:center;padding:4px 0"><img src="${d}" width="200" style="border-radius:50%;background:#000"><br>${n}</div>`).join(''));
await sheet.screenshot({ path: out + '/sim-sheet.png', fullPage: true }); await browser.close();
console.log(fails ? fails + ' failed' : 'all good'); process.exit(fails ? 1 : 0);
