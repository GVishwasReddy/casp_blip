// Section rig: pure function mapping (section, canvas CSS size) to camera + device pose. No three import, no DOM.
//
// Layout is solved in CSS pixels from the canvas size, never from a fixed fraction of the viewport width:
//   wide  (w >= 900, the CSS breakpoint where copy goes two-column): device centred in the text-free area
//         between the copy column and the .wrap right edge, so it stops growing on TV / 4K / ultrawide.
//   stack (w < 900, not landscape phone): device parked in the top band (below the nav, above 38% of the
//         height) in hero/pip/colors, where the copy starts below it.
//   land  (aspect > 1.6 and h < 500, phone landscape): small, in the right 40%.
//   off   (film, preorder, faq; and explode when not wide): scale ~0 and far outside the frustum.
//
// Camera is fixed (vertical fov 32, distance D, looks at origin). Device is 1 world unit wide at scale 1; its
// bounding box (keyring included) spans y -0.27..0.65 around the model origin, so we centre that box, not the origin.
// shortcut: float/drag pitch and parallax are ignored in the fit (a few % of slack is left in every box).

export const FOV_HALF = (16 * Math.PI) / 180;
const TAN = Math.tan(FOV_HALF);
export const D = 6;
export const NAV = 60;
export const BREAK = 900; // keep in sync with the css (max-width:899px) stacked layout
export const BBOX = { y0: -0.27, y1: 0.65 }; // device y extent at scale 1
const BOX_CY = (BBOX.y0 + BBOX.y1) / 2;
const BOX_H = BBOX.y1 - BBOX.y0;
const MAX_PX = 640; // never larger than this on screen (TV / 4K / ultrawide)
const OFF_X = 3; // in half-widths of the viewport
const TINY = 0.0001;

// wideOnly: the copy is full width and vertically centred when stacked, so there is no text-free band; go off-frame there.
// foot = horizontal footprint in device widths (tile ring 1.2, exploded side view 1.4), rot = pose, tiles = ring allowed
export const ANCHORS = {
  hero: { on: true, foot: 1.2, tiles: 1, rot: { x: 0, y: -0.35, z: 0 } },
  pip: { on: true, foot: 1.2, tiles: 0.7, rot: { x: 0, y: 0, z: 0 } },
  film: { on: false },
  music: { on: false },
  explode: { on: true, wideOnly: true, foot: 1.75, tiles: 0, rot: { x: 0.2, y: -0.95, z: 0.04 } },
  colors: { on: true, foot: 1, tiles: 0, rot: { x: 0, y: 0, z: 0 } },
  preorder: { on: false },
  faq: { on: false },
};

export function layoutFor(w, h) {
  if (w / h > 1.6 && h < 500) return 'land';
  return w >= BREAK ? 'wide' : 'stack';
}

// The screen box (px) the device must fit in, plus its footprint.
function boxFor(layout, id, w, h) {
  const foot = ANCHORS[id].foot;
  const gut = Math.min(48, Math.max(20, w * 0.05));
  const wrapW = Math.min(1120, w - 2 * gut), wrapL = (w - wrapW) / 2;
  const exp = id === 'explode';
  let x0, x1, y0, y1;
  if (layout === 'wide') {
    x0 = wrapL + (exp ? Math.min(0.45 * wrapW, 520) + 16 : 0.52 * wrapW);
    x1 = Math.min(w - gut / 2, wrapL + wrapW * 1.06) - (exp ? 170 : 0); // explode leaves room for leader labels
    y0 = NAV + 8; y1 = h - 24;
  } else if (layout === 'land') {
    x0 = w * 0.6; x1 = w - 20; y0 = NAV; y1 = h - 8;
  } else {
    x0 = w * 0.2; x1 = w * 0.8; y0 = NAV + 8; y1 = h * (exp ? 0.34 : 0.38);
  }
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const fitH = layout === 'land' ? 0.8 : layout === 'wide' ? 0.8 : 0.94; // keep headroom for float and drag pitch
  const px = Math.min(bw / foot, (bh * fitH) / BOX_H, MAX_PX, layout === 'land' ? w * 0.3 : Infinity);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, px: Math.max(40, px) };
}

export function createRig() {
  return {
    // view = { w, h } canvas CSS size. aspect kept for the old signature; view wins when given.
    target(aspect, section, explode, view) {
      void explode; // layer separation is owned by the model
      const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
      const w = view?.w > 0 ? view.w : 900 * a, h = view?.h > 0 ? view.h : 900;
      const id = Object.hasOwn(ANCHORS, section) ? section : 'hero';
      const spec = ANCHORS[id];
      const zero = { x: 0, y: 0, z: 0 };
      const base = { cam: { x: 0, y: 0, z: D }, look: { ...zero } };
      const layout = layoutFor(w, h);
      if (!spec.on || (spec.wideOnly && layout !== 'wide')) return { ...base, pos: { x: OFF_X * D * TAN * (w / h), y: 0, z: 0 }, rot: { ...zero }, scale: TINY, tiles: 0 };
      const { cx, cy, px } = boxFor(layout, id, w, h);
      const k = (2 * D * TAN) / h; // world units per CSS px at the z = 0 plane
      const scale = px * k;
      return {
        ...base,
        pos: { x: (cx - w / 2) * k, y: (h / 2 - cy) * k - BOX_CY * scale, z: 0 },
        rot: { ...spec.rot },
        scale,
        tiles: layout === 'wide' ? spec.tiles : 0, // ring is wide-layout only
      };
    },
  };
}

// Device bounding box in CSS px for a target (at scale and pos, ignoring tilt). For tests and debugging.
export function deviceRect(view, t) {
  const k = (2 * D * TAN) / view.h;
  const cx = view.w / 2 + t.pos.x / k, cy = view.h / 2 - (t.pos.y + BOX_CY * t.scale) / k;
  const wpx = t.scale / k, hpx = (BOX_H * t.scale) / k;
  return { l: cx - wpx / 2, r: cx + wpx / 2, t: cy - hpx / 2, b: cy + hpx / 2, w: wpx };
}
