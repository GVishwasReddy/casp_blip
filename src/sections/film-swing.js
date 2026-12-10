// One damped pendulum step. a = angle from vertical (rad), w = rad/s.
export function step(p, dt) {
  p.w += (-p.k * Math.sin(p.a - p.rest) - p.c * p.w) * dt;
  p.a += p.w * dt;
}

// What Blip is doing, strongest reason first.
export function mood({ held, dizzy, speed, idle }) {
  if (dizzy > 0) return 'dizzy';
  if (held) return 'held';
  if (speed > 0.7) return 'happy';
  return idle > 7 ? 'asleep' : 'awake';
}
