import assert from 'node:assert/strict';
import { step, mood } from '../src/sections/film-swing.js';

const p = { a: 1.2, w: 4, rest: 0.4, k: 18, c: 0.9 };
for (let i = 0; i < 1200; i++) step(p, 1 / 60);
assert.ok(Math.abs(p.a - 0.4) < 0.01 && Math.abs(p.w) < 0.01, 'settles at rest angle');

const calm = { held: false, dizzy: 0, speed: 0, idle: 0 };
assert.equal(mood(calm), 'awake');
assert.equal(mood({ ...calm, idle: 8 }), 'asleep');
assert.equal(mood({ ...calm, speed: 2 }), 'happy');
assert.equal(mood({ ...calm, held: true }), 'held');
assert.equal(mood({ ...calm, held: true, dizzy: 1 }), 'dizzy');
console.log('swing ok');
