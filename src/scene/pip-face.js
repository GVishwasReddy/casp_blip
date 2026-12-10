// Blip: the pet face on the device screen. Canvas only, no DOM.
// Contract: createPipFace() -> { texture, update(dtMs, nowMs, pointer) }; pointer is NDC (-1..1, +y up).
import * as THREE from 'three';
import { get, subscribe } from '../state.js';

const W = 512, H = 256, CX = W / 2, CY = H / 2;
const INK = '#0d0d0f', CORAL = '#ff6b57', OFF = '#f5f5f7';
const EYE_DX = 84, EYE_Y = -8, EYE_RX = 40, EYE_RY = 52, PUPIL_R = 15, MOUTH_Y = 62, MAX_GAZE = 12;
const TAU = Math.PI * 2;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp1 = (v) => Math.max(-1, Math.min(1, v));

// Expression channels. Each target sets every channel; the drawn value eases toward it.
const DEFAULT = { open: 1, lid: 0, smile: 0.6, o: 0, dot: 0, z: 0, squint: 0, blush: 0, pupil: 1, dizzy: 0, wobble: 0, bounce: 0, breathe: 0, wiggle: 0, wink: 0, hearts: 0, shades: 0, note: 0, wide: 0, tear: 0, bolt: 0 };
const MOOD = {
  happy: { smile: 1, bounce: 1 },
  sleepy: { open: 0.9, lid: 0.5, smile: 0.15, z: 1, breathe: 1 },
  alert: { open: 1.2, smile: 0, o: 1, dot: 1, pupil: 0.7, wiggle: 1 },
  wink: { wink: 1, smile: 1 },
  hearts: { hearts: 1, smile: 1.1, blush: 1, breathe: 1 },
  cool: { shades: 1, smile: 0.9 },
  music: { squint: 1, note: 1, bounce: 1, smile: 1 },
  wow: { wide: 1, open: 1.3, pupil: 0.55, o: 1 },
  sad: { smile: -0.8, lid: 0.25, tear: 1 },
  charge: { squint: 1, bolt: 1, breathe: 1, smile: 0.9 },
};
const PET = { squint: 1, blush: 1, smile: 1.2 };
const DIZZY = { wink: 0, hearts: 0, shades: 0, note: 0, wide: 0, tear: 0, bolt: 0, dizzy: 1, wobble: 1, smile: -0.6, o: 0, dot: 0, z: 0, squint: 0, blush: 0, bounce: 0, breathe: 0, wiggle: 0, lid: 0, open: 1, pupil: 1 };

function heart(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.3);
  c.bezierCurveTo(x - s, y - s * 0.5, x - s * 0.5, y - s, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.5, x, y + s * 0.3);
  c.closePath();
}

function sparkle(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x, y, x + s, y);
  c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y);
  c.quadraticCurveTo(x, y, x, y - s);
  c.closePath();
}

export function createPipFace() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let mood = get('mood');
  let pendingNotify = false, pendingPet = false, pendingShake = false;
  let alertUntil = 0, petUntil = 0, dizzyUntil = 0;
  subscribe((k) => {
    if (k === 'mood') mood = get('mood');
    else if (k === 'notify') pendingNotify = true;
    else if (k === 'pet') pendingPet = true;
    else if (k === 'shake') pendingShake = true;
  });

  const vals = { ...DEFAULT };
  const gaze = { x: 0, y: 0 };
  let particles = [];
  let nextBlink = -1, blinkStart = -1, blink = 0;
  let dirty = true;

  function drawSpiral(ex, spin) {
    ctx.strokeStyle = OFF; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let a = 0; a <= 2.6 * TAU; a += 0.12) {
      const r = a * 2.4;
      const x = ex + Math.cos(a + spin) * r, y = EYE_Y + Math.sin(a + spin) * r;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function drawEye(s, breath, spin) {
    const ex = s * EYE_DX;
    const eyeA = (1 - vals.dizzy) * (1 - vals.hearts) * (1 - vals.shades);
    const squint = Math.max(vals.squint, s > 0 ? vals.wink : 0);
    if (vals.dizzy > 0.01) { ctx.globalAlpha = vals.dizzy; drawSpiral(ex, spin); }
    if (eyeA < 0.01) return;
    const ry = Math.max(0.5, EYE_RY * vals.open * (1 + breath) * (1 - squint));
    const bodyA = eyeA * (1 - squint);
    if (bodyA > 0.01) {
      ctx.save();
      ctx.globalAlpha = bodyA;
      ctx.beginPath(); ctx.ellipse(ex, EYE_Y, EYE_RX, ry, 0, 0, TAU); ctx.clip();
      ctx.fillStyle = OFF; ctx.fillRect(ex - EYE_RX, EYE_Y - EYE_RY, EYE_RX * 2, EYE_RY * 2);
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(ex + gaze.x * MAX_GAZE, EYE_Y + gaze.y * MAX_GAZE, PUPIL_R * vals.pupil, 0, TAU); ctx.fill();
      // lid: resting droop (sleepy) or the blink, covering the top of the eye
      const lid = Math.max(vals.lid, blink);
      if (lid > 0.001) ctx.fillRect(ex - EYE_RX - 2, EYE_Y - ry - 2, EYE_RX * 2 + 4, ry * 2 * lid + 2);
      ctx.restore();
    }
    if (squint > 0.01) {
      // happy closed-eye arc
      ctx.globalAlpha = squint * eyeA;
      ctx.strokeStyle = OFF; ctx.lineWidth = 11; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(ex, EYE_Y + 14, 30, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    }
  }

  function draw(now, dx, dy, rot, breath, spin, ping) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(CX, CY, 0, CX, CY, 230);
    glow.addColorStop(0, 'rgba(255,107,87,0.2)'); glow.addColorStop(1, 'rgba(255,107,87,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // Face in its own transform so bounce, wiggle and wobble move it as one
    ctx.save();
    ctx.translate(CX + dx, CY + dy); ctx.rotate(rot);
    drawEye(-1, breath, spin); drawEye(1, breath, spin);
    for (const s of [-1, 1]) {
      if (vals.hearts > 0.01) { ctx.globalAlpha = vals.hearts; ctx.fillStyle = CORAL; heart(ctx, s * EYE_DX, EYE_Y + 14, 58); ctx.fill(); }
      if (vals.shades > 0.01) {
        ctx.globalAlpha = vals.shades; ctx.fillStyle = OFF;
        ctx.beginPath(); ctx.roundRect(s * EYE_DX - 62, EYE_Y - 30, 124, 62, [10, 10, 40, 40]); ctx.fill();
        ctx.fillRect(s < 0 ? -24 : 0, EYE_Y - 22, 24, 8);
      }
    }
    if (vals.tear > 0.01) {
      const p = REDUCED ? 0.4 : (now / 1600) % 1, y = EYE_Y + 48 + p * 40;
      ctx.globalAlpha = vals.tear * (1 - p * 0.6); ctx.fillStyle = '#7cc4ff';
      ctx.beginPath(); ctx.moveTo(-EYE_DX - 26, y); ctx.quadraticCurveTo(-EYE_DX - 44, y + 28, -EYE_DX - 26, y + 30); ctx.quadraticCurveTo(-EYE_DX - 8, y + 28, -EYE_DX - 26, y); ctx.fill();
    }
    if (vals.blush > 0.01) {
      ctx.globalAlpha = vals.blush * 0.4; ctx.fillStyle = CORAL;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * (EYE_DX + 6), EYE_Y + EYE_RY + 12, 20, 11, 0, 0, TAU); ctx.fill(); }
    }
    // mouth: a curve, cross-faded to an 'o' while alert
    ctx.strokeStyle = CORAL; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.globalAlpha = 1 - vals.o;
    ctx.beginPath(); ctx.moveTo(-22, MOUTH_Y); ctx.quadraticCurveTo(0, MOUTH_Y + 30 * vals.smile, 22, MOUTH_Y); ctx.stroke();
    if (vals.o > 0.01) { ctx.globalAlpha = vals.o; ctx.beginPath(); ctx.arc(0, MOUTH_Y + 2, 9 + 9 * vals.wide, 0, TAU); ctx.stroke(); }
    ctx.restore();

    // notification dot with ping ring (ping < 0 under reduced motion)
    if (vals.dot > 0.01) {
      const x = W * 0.84, y = H * 0.2;
      if (ping >= 0) {
        ctx.globalAlpha = (1 - ping) * 0.7 * vals.dot; ctx.strokeStyle = CORAL; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 9 + ping * 16, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = vals.dot; ctx.fillStyle = CORAL;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
    }

    if (vals.note > 0.01) {
      ctx.globalAlpha = vals.note; ctx.fillStyle = CORAL; ctx.font = '700 60px -apple-system, sans-serif';
      ctx.fillText('\u266B', W * 0.82, H * 0.24 + (REDUCED ? 0 : Math.sin(now * 0.006) * 8));
    }
    if (vals.bolt > 0.01) {
      ctx.globalAlpha = vals.bolt * (REDUCED ? 1 : 0.7 + 0.3 * Math.sin(now * 0.006)); ctx.fillStyle = '#ffd54a';
      ctx.beginPath(); [[448, 18], [418, 62], [438, 62], [428, 100], [462, 50], [442, 50]].forEach(([x, y]) => ctx.lineTo(x, y)); ctx.fill();
    }

    // sleep 'z' glyphs floating up from the right eye
    if (vals.z > 0.01) {
      ctx.fillStyle = OFF;
      for (let i = 0; i < 2; i++) {
        const p = REDUCED ? 0.3 + i * 0.3 : (now / 2400 + i * 0.5) % 1;
        ctx.globalAlpha = vals.z * Math.sin(p * Math.PI) * 0.85;
        ctx.font = `600 ${20 + p * 16}px Inter, -apple-system, sans-serif`;
        ctx.fillText('z', CX + 56 + p * 40, CY - 64 - p * 70);
      }
    }

    // pet hearts and sparkles rising
    particles = particles.filter((p) => now - p.born < 1400);
    for (const p of particles) {
      const age = now - p.born;
      if (age < 0) continue;
      const q = age / 1400;
      const x = CX + p.x + Math.sin(q * 5 + p.ph) * 10, y = CY + 80 - q * 190;
      ctx.globalAlpha = Math.min(1, q * 5) * (1 - q) * 0.95;
      if (p.spark) { ctx.fillStyle = OFF; sparkle(ctx, x, y, p.size); }
      else { ctx.fillStyle = CORAL; heart(ctx, x, y, p.size); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function spawnHearts(now) {
    for (let i = 0; i < 7; i++) {
      particles.push({ born: now + i * 110, spark: i % 3 === 0, x: rand(-110, 110), size: rand(10, 16), ph: rand(0, TAU) });
    }
  }

  function update(dtMs, nowMs, pointer = { x: 0, y: 0 }) {
    const now = nowMs;
    const dt = Math.min(dtMs, 100) / 1000;
    const m = REDUCED ? 0 : 1; // motion amount: zero under reduced motion

    if (pendingNotify) { alertUntil = now + 2000; pendingNotify = false; }
    if (pendingPet) { petUntil = now + 1200; pendingPet = false; if (!REDUCED) spawnHearts(now); }
    if (pendingShake) { dizzyUntil = now + 1500; pendingShake = false; }

    // Target expression: mood, then alert, pet and dizzy override in that order
    const target = { ...DEFAULT, ...(MOOD[mood] || MOOD.happy) };
    if (now < alertUntil) Object.assign(target, MOOD.alert);
    if (now < petUntil) Object.assign(target, PET);
    if (now < dizzyUntil) Object.assign(target, DIZZY);

    // Ease every channel
    const k = 1 - Math.exp(-dt * 7);
    let changed = false;
    for (const key in vals) {
      const d = (target[key] - vals[key]) * k;
      if (Math.abs(d) > 1e-4) changed = true;
      vals[key] += d;
    }

    // Pupils follow the pointer, damped (NDC +y is up, canvas +y is down)
    const gx = REDUCED ? 0 : clamp1(pointer.x), gy = REDUCED ? 0 : -clamp1(pointer.y);
    const kg = 1 - Math.exp(-dt * 8);
    const gdx = (gx - gaze.x) * kg, gdy = (gy - gaze.y) * kg;
    gaze.x += gdx; gaze.y += gdy;
    if (Math.abs(gdx) > 1e-4 || Math.abs(gdy) > 1e-4) changed = true;

    // Idle blink every 3-6s (the one allowed blink); off under reduced motion
    let blinking = false;
    if (!REDUCED) {
      if (nextBlink < 0) nextBlink = now + rand(3000, 6000);
      if (blinkStart < 0 && now >= nextBlink) blinkStart = now;
      if (blinkStart >= 0) {
        const p = (now - blinkStart) / 180;
        if (p >= 1) { blinkStart = -1; blink = 0; nextBlink = now + rand(3000, 6000); }
        else { blink = Math.sin(p * Math.PI); blinking = true; }
      }
    }

    // Redraw only while something moves: always for live moods, otherwise until eases settle
    const animating = !REDUCED || changed || blinking || particles.length > 0 || dirty;
    if (!animating) return;
    dirty = false;

    const dx = (vals.wiggle * 6 * Math.sin(now * 0.0314) + vals.wobble * 10 * Math.sin(now * 0.0094)) * m;
    const dy = -Math.abs(Math.sin(now * 0.0026)) * 7 * vals.bounce * m;
    const breath = Math.sin(now * 0.00157) * 0.03 * vals.breathe * m;
    const rot = 0.08 * vals.wobble * Math.sin(now * 0.0094) * m;
    const spin = REDUCED ? 0 : now * 0.004;
    const ping = REDUCED ? -1 : (now % 900) / 900;

    draw(now, dx, dy, rot, breath, spin, ping);
    texture.needsUpdate = true;
  }

  return { texture, update };
}
