// Dot on the device screen: Kao (src/lib/kao.js) drawn into a canvas texture.
// Contract: createPipFace() -> { texture, update(dtMs, nowMs, pointer) }; pointer is NDC (-1..1, +y up).
import * as THREE from 'three';
import { get, subscribe } from '../state.js';
import { createKao, KAO_W, KAO_H } from '../lib/kao.js';

const SCALE = 2; // 720x720: sharp at the size it is shown, and cheap to upload every frame
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp1 = (v) => Math.max(-1, Math.min(1, v));

export function createPipFace() {
  const canvas = document.createElement('canvas');
  canvas.width = KAO_W * SCALE; canvas.height = KAO_H * SCALE;
  const ctx = canvas.getContext('2d'); ctx.scale(SCALE, SCALE);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const kao = createKao({ calm: REDUCED });
  const look = { x: 0, y: 0, active: false };
  const until = { alert: 0, petted: 0, dizzy: 0 }; // short reactions, strongest last
  const pending = new Set();
  subscribe((k) => { if (k === 'notify' || k === 'pet' || k === 'shake') pending.add(k); });
  let drawn = null;

  function update(dtMs, now, pointer = { x: 0, y: 0 }) {
    if (pending.has('notify')) until.alert = now + 2600;
    if (pending.has('pet')) until.petted = now + 1800;
    if (pending.has('shake')) until.dizzy = now + 1800;
    pending.clear();
    let mood = get('mood');
    for (const m in until) if (now < until[m]) mood = m;
    if (REDUCED && mood === drawn) return;
    drawn = mood;

    const dt = Math.min(dtMs, 100) / 1000, k = 1 - Math.exp(-dt * 6);
    look.x += (clamp1(pointer.x) - look.x) * k;
    look.y += (-clamp1(pointer.y) - look.y) * k;
    look.active = pointer.x !== 0 || pointer.y !== 0;
    kao.draw(ctx, now / 1000, dt, look, mood);
    texture.needsUpdate = true;
  }
  return { texture, update };
}
