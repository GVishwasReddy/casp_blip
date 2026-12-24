// Section rig: pure function mapping (section, canvas CSS size) to camera + device pose. No three import, no DOM.
//
// Layout is solved in CSS pixels from the canvas size, never from a fixed fraction of the viewport width:
//   wide  (aspect >= 1.2, the CSS switch to two columns): device centred in the text-free area beside the
//         copy column; it stays put while its sections are on screen and leaves with them (shiftFor).
//   stack (aspect < 1.2): device in the section's top band (above 38% of the height) in hero/pip/colors,
//         scrolling with that section so the copy never covers it.
//   land  (aspect > 1.6 and h < 500, phone landscape): small, in the right 40%.
//   off   (film, preorder, faq; and explode when not wide): scale ~0 and far outside the frustum.
//
// Camera is fixed (vertical fov 32, distance D, looks at origin). Device is 1 world unit wide at scale 1; its
// bounding box (keyring included) spans y -0.51..0.89 around the model origin, so we centre that box, not the origin.
// shortcut: float/drag pitch and parallax are ignored in the fit (a few % of slack is left in every box).

export const FOV_HALF = (16 * Math.PI) / 180;
const TAN = Math.tan(FOV_HALF);
export const D = 6;
export const NAV = 72;
export const WRAP = 1320; // --max in styles/tokens.css, before its scale
export const BBOX = { y0: -0.51, y1: 0.89 }; // device y extent at scale 1
const BOX_CY = (BBOX.y0 + BBOX.y1) / 2;
const BOX_H = BBOX.y1 - BBOX.y0;
const MAX_PX = 515; // never wider than this on screen (TV / 4K / ultrawide); the keyring makes it 1.4x as tall
const OFF_X = 3; // in half-widths of the viewport
const TINY = 0.0001;

// wideOnly: the copy is full width and vertically centred when stacked, so there is no text-free band; go off-frame there.
// foot = horizontal footprint in device widths (margin 1.2), rot = pose
export const ANCHORS = {
  hero: { on: true, foot: 1.2, rot: { x: 0, y: -0.35, z: 0 } },
  pip: { on: true, foot: 1.2, rot: { x: 0, y: 0, z: 0 } },
  film: { on: false },
  music: { on: false },
  explode: { on: true, wideOnly: true, foot: 1.2, rot: { x: 0.1, y: -0.5, z: 0 } },
  colors: { on: true, foot: 1, rot: { x: 0, y: 0, z: 0 } },
  preorder: { on: false },
  faq: { on: false },
};

// --u from styles/tokens.css: the layout scale on very large screens
const step = (v, steps, base) => steps.reduce((u, [min, k]) => (v >= min ? k : u), base);
export const uFor = (w, h) => Math.min(
  step(w, [[1800, 1.2], [2300, 1.5], [2800, 1.8], [3300, 2.1], [3800, 2.4]], 1),
  step(h, [[1101, 1.5], [1301, 1.8], [1501, 2.1], [1801, 3]], 1.2),
);
export const wrapFor = (w, h, u = uFor(w, h)) => {
  const gut = Math.min(48 * u, Math.max(20, w * 0.05)), wrapW = Math.min(WRAP * u, w - 2 * gut);
  return { gut, wrapW, wrapL: (w - wrapW) / 2 };
};
export const HERO_COPY = 0.33; // .hero-top max-width, in viewport widths (hero.css)
export const SHORT = 520; // up to this height the hero copy takes 54vw and the device goes right (hero.css)

export function layoutFor(w, h) {
  if (w / h > 1.6 && h < 500) return 'land';
  return w / h >= 1.2 ? 'wide' : 'stack'; // keep in sync with the css aspect-ratio queries
}

// The screen box (px) the device must fit in, plus its footprint.
function boxFor(layout, id, w, h, u) {
  const foot = ANCHORS[id].foot;
  const { gut, wrapW, wrapL } = wrapFor(w, h, u);
  const exp = id === 'explode';
  let x0, x1, y0, y1;
  if (id === 'hero' && layout !== 'stack' && h <= SHORT) {
    x0 = w * 0.6; x1 = w - 20; y0 = NAV; y1 = h - 8;
  } else if (layout === 'wide' && id === 'hero') {
    // in front of the wordmark, above its lower half (hero.css)
    x0 = gut + w * HERO_COPY; x1 = w * 1.2 - x0; y0 = NAV + 4; y1 = h * 0.72;
  } else if (layout === 'wide') {
    x0 = wrapL + (exp ? Math.min(0.45 * wrapW, 520 * u) + 16 : 0.52 * wrapW);
    x1 = Math.min(w - gut / 2, wrapL + wrapW * 1.06);
    y0 = NAV + 8; y1 = h - 24;
  } else if (layout === 'land') {
    x0 = w * 0.6; x1 = w - 20; y0 = NAV; y1 = h - 8;
  } else {
    x0 = w * 0.08; x1 = w * 0.92; y0 = NAV + 8; y1 = h * 0.38;
  }
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const fitH = layout === 'land' ? 0.8 : layout === 'wide' ? 0.8 : 0.94; // keep headroom for float and drag pitch
  const px = Math.min(bw / foot, (bh * fitH) / BOX_H, MAX_PX, layout === 'land' ? w * 0.3 : Infinity);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, px: Math.max(40, px) };
}

export function createRig() {
  return {
    // view = { w, h } canvas CSS size. aspect kept for the old signature; view wins when given.
    // Optional, read from the page so both agree: view.s = 100svh, view.u = --u, view.layout = the CSS layout.
    target(aspect, section, explode, view) {
      void explode; // layer separation is owned by the model
      const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
      const w = view?.w > 0 ? view.w : 900 * a, h = view?.h > 0 ? view.h : 900;
      const id = Object.hasOwn(ANCHORS, section) ? section : 'hero';
      const spec = ANCHORS[id];
      const zero = { x: 0, y: 0, z: 0 };
      const base = { cam: { x: 0, y: 0, z: D }, look: { ...zero } };
      const s = view?.s || h, layout = view?.layout || layoutFor(w, s);
      if (!spec.on || (spec.wideOnly && layout !== 'wide')) return { ...base, pos: { x: OFF_X * D * TAN * (w / h), y: 0, z: 0 }, rot: { ...zero }, scale: TINY };
      const { cx, cy, px } = boxFor(layout, id, w, s, view?.u || uFor(w, s));
      const k = (2 * D * TAN) / h; // world units per CSS px at the z = 0 plane
      const scale = px * k;
      return {
        ...base,
        pos: { x: (cx - w / 2) * k, y: (h / 2 - cy) * k - BOX_CY * scale, z: 0 },
        rot: { ...spec.rot },
        scale,
      };
    },
  };
}

// Is the device shown in this section at this layout?
export const isOn = (id, layout) => !!ANCHORS[id]?.on && (layout === 'wide' || !ANCHORS[id].wideOnly);

// CSS px to move the device down by, so it never sits over a neighbouring section.
// rect = deviceRect at rest; top/bottom = viewport edges of the section(s) it belongs to.
export function shiftFor(layout, rect, top, bottom) {
  if (layout === 'stack') return top; // lives in the section's top band
  return Math.min(Math.max(0, top - rect.t), bottom - 16 - rect.b);
}

// Device bounding box in CSS px for a target (at scale and pos, ignoring tilt). For tests and debugging.
export function deviceRect(view, t) {
  const k = (2 * D * TAN) / view.h;
  const cx = view.w / 2 + t.pos.x / k, cy = view.h / 2 - (t.pos.y + BOX_CY * t.scale) / k;
  const wpx = t.scale / k, hpx = (BOX_H * t.scale) / k;
  return { l: cx - wpx / 2, r: cx + wpx / 2, t: cy - hpx / 2, b: cy + hpx / 2, w: wpx };
}
