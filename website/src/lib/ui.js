// Shared markup. A ruled chapter line opens every section below the hero.
export const secHead = (n, label) => `<div class="sec-head" data-rv="fade"><span>${n}</span><b>${label}</b><i aria-hidden="true"></i></div>`;
// Calls fn when the element's size in device pixels changes: a CSS resize, browser zoom, or a move to a screen with another pixel ratio.
export function onPixelResize(el, fn) {
  new ResizeObserver(() => fn()).observe(el);
  const watch = () => matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { fn(); watch(); }, { once: true });
  watch();
}
export const ARROW = '<svg class="ar" viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M3 11 11 3M5 3h6v6"/></svg>';
