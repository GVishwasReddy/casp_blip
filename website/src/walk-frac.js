// Shared by tools/walk (renderer) and walk.js (live handoff): last-frame video size and keychain width as a fraction of it.
export const WIDE = [1600, 900];
export const TALL = [720, 1280];
export const FRAC = (w, h) => (h > w ? 0.62 : 0.3);
