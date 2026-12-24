// Self-check for src/scene/rig.js. Run: node tests/rig.check.mjs
// Asserts the device never enters a text zone across the size matrix (TV .. small phone, portrait + landscape).
import assert from 'node:assert/strict';
import { createRig, ANCHORS, layoutFor, deviceRect, isOn, shiftFor, wrapFor, uFor, NAV, HERO_COPY } from '../src/scene/rig.js';

const rig = createRig();
const SECTIONS = Object.keys(ANCHORS);
const OFF = ['music', 'film', 'preorder', 'faq'];
const SIZES = [
  [3840, 2160], [2560, 1440], [3440, 1440], [1920, 1080], [1440, 900], [1280, 720], [1024, 768], [1024, 640],
  [768, 1024], [834, 1194], [1024, 1366], [430, 932], [360, 640], [320, 568], [844, 390], [667, 375],
  [1080, 900], [960, 600], [1440, 510], [720, 450], [600, 495],
];
const finite = (v) => ['x', 'y', 'z'].every((k) => Number.isFinite(v[k]));

for (const [w, h] of SIZES) {
  const view = { w, h }, layout = layoutFor(w, h);
  const { gut, wrapW, wrapL } = wrapFor(w, h);
  for (const s of SECTIONS) {
    const tag = `${s}@${w}x${h}(${layout})`;
    const t = rig.target(w / h, s, 0, view);
    for (const k of ['cam', 'look', 'pos', 'rot']) assert.ok(finite(t[k]), `${tag} ${k} finite`);
    assert.ok(t.scale > 0 && Number.isFinite(t.scale), `${tag} scale`);
    const r = deviceRect(view, t);
    if (OFF.includes(s) || (s === 'explode' && layout !== 'wide')) {
      assert.ok(t.scale < 0.01 && r.l > w, `${tag} off-frame`);
      continue;
    }
    assert.ok(r.l >= 0 && r.r <= w && r.t >= NAV - 1 && r.b <= h, `${tag} inside viewport ${JSON.stringify(r)}`);
    assert.ok(r.w <= 640 + 1e-6, `${tag} capped, got ${r.w}`);
    if (layout === 'wide') {
      const copyEdge = s === 'hero' ? gut + w * HERO_COPY : wrapL + (s === 'explode' ? Math.min(0.45 * wrapW, 520 * uFor(w, h)) : 0.46 * wrapW); // copy column right edge
      assert.ok(r.l >= copyEdge, `${tag} clear of the copy column (l ${r.l.toFixed(0)} < ${copyEdge.toFixed(0)})`);
      assert.ok(r.r <= wrapL + wrapW * 1.06 + 1, `${tag} not past the wrap edge`);
      assert.ok(r.w >= Math.min(200, w * 0.15), `${tag} not tiny (${r.w.toFixed(0)})`);
    } else if (layout === 'stack') {
      assert.ok(r.b <= 0.38 * h + 1, `${tag} in the top 38% (b ${r.b.toFixed(0)} > ${(0.38 * h).toFixed(0)})`);
      // 90, not 120: the round body is as tall as it is wide, so the band limits it. A 90px circle shows about the same screen area as the old 120px rectangle.
      assert.ok(r.w >= 90, `${tag} readable size (${r.w.toFixed(0)})`);
    } else {
      assert.ok(r.l >= 0.58 * w, `${tag} phone landscape: right side`);
      assert.ok(r.w <= 0.31 * w && r.b <= h, `${tag} phone landscape: small`);
    }
  }
}

// layout selection
assert.equal(layoutFor(1440, 900), 'wide');
assert.equal(layoutFor(899, 1200), 'stack');
assert.equal(layoutFor(1000, 900), 'stack'); // the css is one column here
assert.equal(layoutFor(844, 390), 'land');
assert.equal(layoutFor(1024, 768), 'wide');

// the device never leaves its own sections
const rect = { t: 150, b: 600 };
assert.equal(shiftFor('wide', rect, 0, 2000), 0, 'at rest');
assert.equal(shiftFor('wide', rect, -900, 500) + rect.b, 500 - 16, 'leaves upwards with the section end');
assert.equal(shiftFor('wide', rect, 700, 3000) + rect.t, 700, 'arrives with the section start');
assert.equal(shiftFor('stack', rect, -300, 500), -300, 'stacked: scrolls with its section');
assert.ok(isOn('explode', 'wide') && !isOn('explode', 'stack') && !isOn('music', 'wide'));

// 4K / ultrawide: device size stays the same as a 1440 desktop's order of magnitude (no unbounded growth)
const wpx = (w, h) => deviceRect({ w, h }, rig.target(w / h, 'hero', 0, { w, h })).w;
assert.ok(wpx(3840, 2160) <= 640 && wpx(3440, 1440) <= 640, 'TV / ultrawide capped');
assert.ok(Math.abs(wpx(3840, 2160) - wpx(1920, 1080)) < 120, '4K close to 1080p size');

// Fallbacks: bad section, missing view
assert.deepEqual(rig.target(1.78, 'nope', 0), rig.target(1.78, 'hero', 0));
for (const a of [NaN, 0, -1]) assert.ok(Number.isFinite(rig.target(a, 'hero', 0).scale));
for (const s of SECTIONS) assert.ok(ANCHORS[s], s);

console.log(`rig.check: all assertions passed (${SIZES.length} sizes x ${SECTIONS.length} sections)`);
