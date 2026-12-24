// Kao: Dot's face. A tiny terminal that speaks in kaomoji, typed one character at a time.
// Ported 1:1 from the approved concept (sizes, colours, timing and the six core moods). Canvas only: no DOM, no three.
// The screen is round: draws in a fixed 360x360 space, of which only the inscribed circle is seen, and keeps the text inside it.
// Scale the context first for a sharper canvas.
import { onPixelResize } from './ui.js';

export const KAO_W = 360, KAO_H = 360, KAO_BG = '#0b0706';
const CORAL = '#FF6B57', PHOSPHOR = '#FF8A72', MONO = 'ui-monospace, Menlo, monospace';

export const KAO = {
  // the concept's six
  idle: ['(・ω・)', '(・ᴗ・)', '(°ω°)', '(・ω・)'],
  happy: ['(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧', '٩(ˊᗜˋ)و', '(＾▽＾)', '\\(^o^)/'],
  alert: ['(⊙_⊙)!', '(°ロ°)!!', '(ʘᗝʘ)'],
  sleepy: ['(－_－) zzZ', '(-.-)Zzz', '(ᴗ˳ᴗ)…'],
  dizzy: ['(@_@;)', '(×_×)', '(⊙.☉)7', '~(˘▾˘~)'],
  petted: ['(=^･ω･^=)', '(っ˘ω˘ς)', '(˶ᵔ ᵕ ᵔ˶)', '(ฅ˘ω˘ฅ)'],
  // the site's other moments, in the same voice
  wink: ['(・ω<)~*', '(^_-)', '(・ᴗ<)'],
  hearts: ['(♡ω♡)', '(´♡‿♡`)', '(♡ᴗ♡)'],
  cool: ['(⌐■_■)', '(•_•)>⌐■-■', '(⌐■ᴗ■)'],
  music: ['♪(・ω・)♪', '~(˘▾˘~)♪', '♪(＾ᴗ＾)♪'],
  wow: ['(ﾟoﾟ)!!', 'Σ(°△°)', '(◉o◉)'],
  sad: ['(╥_╥)', '(;ω;)', '(｡•́︿•̀｡)'],
  charge: ['(ᵔᴗᵔ)+', '(ᵔᴗᵔ)++', '(ᵔᴗᵔ)+++'],
};
const LOOK = { left: '(・ω・  )', right: '(  ・ω・)', up: '(˙ω˙)', blink: '(－ω－)' };
const LOOKS = Object.values(LOOK);
const SUB = {
  idle: '', happy: '> yay!!', alert: '> mom: are you home?', sleepy: '> brb, napping', dizzy: '> pls stop shaking me', petted: '> more pls',
  wink: '> psst, hi', hearts: '> aww, for me?', cool: '> heading out', music: '> this song!!', wow: '> whoa!!', sad: '> missed call: mom', charge: '> nom nom nom',
};
const SAFE = 166; // text stays within this radius
// how much to shrink a line of width w (height h, centred at y) so it fits the circle there; never enlarges
const fit = (w, y, h) => Math.min(1, (2 * Math.sqrt(SAFE ** 2 - (Math.abs(y - KAO_H / 2) + h / 2) ** 2)) / w);
const HOP = new Set(['happy', 'music']), LOVE = new Set(['petted', 'hearts']);

// calm: reduced motion. The settled face is drawn at once, with no typing, blinking, sway or flicker.
export function createKao({ calm = false } = {}) {
  let text = [], sub = [], tick = 0, vi = 0, vt = 0, shown = null, blinkIn = 2;
  let goal = text, subGoal = sub; // the full lines being typed; while the old line is deleted they stay on it, so its size never jumps
  const same = (a, b) => a.length <= b.length && a.every((ch, i) => ch === b[i]);

  function blinkAmount(dt) {
    blinkIn -= dt;
    if (blinkIn > 0) return 1;
    const p = -blinkIn / 0.15;
    if (p >= 1) blinkIn = 2.4 + Math.random() * 3;
    return 1 - Math.sin(Math.min(1, p) * Math.PI);
  }

  function settle(mood) { shown = mood; vi = 0; vt = 0; text = Array.from(KAO[mood][0]); sub = Array.from(SUB[mood]); goal = text.slice(); subGoal = sub.slice(); }

  // t: seconds, dt: seconds since the last draw, look: { x, y, active } with -1..1 and +y down
  function draw(c, t, dt, look, moodIn) {
    const mood = KAO[moodIn] ? moodIn : 'idle';
    if (calm) { settle(mood); t = 0; look = { x: 0, y: 0, active: false }; }
    c.fillStyle = KAO_BG; c.fillRect(0, 0, KAO_W, KAO_H);
    if (!calm) {
      const blink = mood === 'sleepy' ? 1 : blinkAmount(dt);
      if (shown !== mood) { shown = mood; vi = 0; vt = 0; }
      vt += dt; if (vt > 2.6) { vt = 0; vi++; }
      const set = KAO[mood];
      let face = set[vi % set.length];
      if (mood === 'idle') {
        if (blink < 0.4) face = LOOK.blink;
        else if (look.active && look.x < -0.35) face = LOOK.left;
        else if (look.active && look.x > 0.35) face = LOOK.right;
        else if (look.active && look.y < -0.45) face = LOOK.up;
      }
      const target = Array.from(face), subT = Array.from(SUB[mood]);
      if (mood === 'idle' && (LOOKS.includes(face) || LOOKS.includes(text.join('')))) text = target.slice(); // glances and blinks are instant
      tick += dt;
      while (tick > 0.045) {
        tick -= 0.045;
        if (!same(text, target)) text.pop(); else if (text.length < target.length) text.push(target[text.length]);
        if (!same(sub, subT)) sub.pop(); else if (sub.length < subT.length && text.length === target.length) sub.push(subT[sub.length]);
      }
      if (same(text, target)) goal = target;
      if (same(sub, subT)) subGoal = subT;
    }

    // canvas blur ignores the transform; the concept's glow was tuned on a 2x screen, so keep that ratio at any size
    const glow = Math.abs(c.getTransform().a) / 2;
    c.save();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.font = `600 14px ${MONO}`; c.fillStyle = 'rgba(255,138,114,.45)'; c.textAlign = 'center'; c.fillText('dot@clasp:~$', KAO_W / 2, 60); c.textAlign = 'left';
    c.font = '600 46px ui-monospace, Menlo, "Hiragino Sans", monospace'; c.textBaseline = 'middle';
    const y0 = KAO_H / 2 - (sub.length ? 14 : 0);
    // room for the glance (10 each side) and, on a face without a second line, the cursor (24 each side, as the face is centred)
    const k = fit(c.measureText(goal.join('')).width + (subGoal.length ? 20 : 68), KAO_H / 2 - (subGoal.length ? 14 : 0), 46);
    c.font = `600 ${46 * k}px ui-monospace, Menlo, "Hiragino Sans", monospace`;
    const str = text.join(''), w = c.measureText(str).width, x0 = KAO_W / 2 - w / 2 + look.x * 10;
    // red and blue fringe, then the glowing phosphor on top
    c.globalAlpha = 0.55; c.fillStyle = '#3fd0ff'; c.fillText(str, x0 - 1.5, y0);
    c.fillStyle = '#ff3b6b'; c.fillText(str, x0 + 1.5, y0);
    c.globalAlpha = 1; c.fillStyle = PHOSPHOR; c.shadowColor = CORAL; c.shadowBlur = 18 * glow;
    if (mood === 'dizzy') { let xx = x0; text.forEach((ch, i) => { c.fillText(ch, xx, y0 + (calm ? 0 : Math.sin(t * 10 + i) * 6)); xx += c.measureText(ch).width; }); }
    else c.fillText(str, x0, y0 + (HOP.has(mood) ? Math.sin(t * 8) * 3 : 0));
    const cursor = Math.floor(t * 2) % 2 === 0;
    if (cursor && !sub.length) c.fillRect(x0 + w + 6 * k, y0 - 20 * k, 18 * k, 40 * k);
    if (sub.length) {
      c.font = `600 18px ${MONO}`; c.shadowBlur = 8 * glow;
      const k2 = fit(c.measureText(subGoal.join('')).width + 28, KAO_H / 2 + 38, 20); c.font = `600 ${18 * k2}px ${MONO}`;
      const s2 = sub.join(''), w2 = c.measureText(s2).width; c.fillText(s2, KAO_W / 2 - w2 / 2, y0 + 52);
      if (cursor) c.fillRect(KAO_W / 2 + w2 / 2 + 4, y0 + 42, 10, 20);
    }
    if (LOVE.has(mood) && !calm) {
      c.font = `600 20px ${MONO}`;
      for (let i = 0; i < 4; i++) { const p = (t * 0.6 + i / 4) % 1; c.globalAlpha = Math.sin(p * Math.PI); c.fillText('♡', 99 + i * 50, KAO_H - 44 - p * 40); }
    }
    c.restore();
    // scanlines and a faint phosphor flicker
    c.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < KAO_H; y += 3) c.fillRect(0, y, KAO_W, 1);
    c.fillStyle = `rgba(255,138,114,${0.015 + (calm ? 0.0075 : Math.random() * 0.015)})`; c.fillRect(0, 0, KAO_W, KAO_H);
  }
  return { draw, settle };
}

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Puts a live Kao on a <canvas>, never drawn smaller than `width` CSS px. It only runs while on screen. `live: false` shows a settled face until play(true).
export function mountKao(canvas, { mood = 'idle', live = true, width = KAO_W } = {}) {
  const c = canvas.getContext('2d');
  const size = () => { // true if the canvas had to change, which also clears it
    const px = Math.round(Math.max(width, canvas.clientWidth) * Math.min(2, globalThis.devicePixelRatio || 1));
    if (canvas.width === px && canvas.height === px) return false;
    canvas.width = canvas.height = px; c.scale(px / KAO_W, px / KAO_W);
    return true;
  };
  size();
  const kao = createKao({ calm: REDUCED });
  const look = { x: 0, y: 0, active: false }, to = { x: 0, y: 0 };
  let raf = 0, last = 0, visible = false;
  const paint = (dt, now) => kao.draw(c, now / 1000, dt, look, mood);
  const still = () => { kao.settle(mood); paint(0, 0); };
  const frame = (now) => {
    raf = 0;
    if (!visible || !live || REDUCED) return;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const k = 1 - Math.exp(-dt * 6);
    look.x += (to.x - look.x) * k; look.y += (to.y - look.y) * k;
    paint(dt, now);
    raf = requestAnimationFrame(frame);
  };
  const run = () => { if (!raf && visible && live && !REDUCED) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; run(); }).observe(canvas);
  still();
  onPixelResize(canvas, () => { if (size()) { if (live && !REDUCED) paint(0, performance.now()); else still(); } });
  return {
    setMood(m) { if (m === mood) return; mood = m; if (!live || REDUCED) still(); },
    play(on) { if (on === live) return; live = on; if (on) run(); else still(); },
    look(x, y, active = true) { to.x = Math.max(-1, Math.min(1, x)); to.y = Math.max(-1, Math.min(1, y)); look.active = active; },
  };
}
