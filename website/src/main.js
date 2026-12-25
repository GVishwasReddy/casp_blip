import './styles/tokens.css';
import './styles/base.css';
import './styles/pop.css';
import './styles/night.css';
import { get, set, subscribe } from './state.js';
import { initFx } from './lib/fx.js';
import { reveal, initChrome, keepPlace } from './lib/chrome.js';
import introPip from './lib/intro-pip.js';
import glbUrl from './scene/clasp.glb?url'; // the build adds a content hash to the name, so a new model is never mixed with a cached old one
// Intro choice: ?intro=count (0-100 count, default) or ?intro=pip (Dot wakes up). Remembered in localStorage.
let intro = new URLSearchParams(location.search).get('intro');
try { if (intro) localStorage.setItem('clasp-intro', intro); else intro = localStorage.getItem('clasp-intro'); } catch {}
if (intro === 'pip') window.__claspIntro = introPip;
initFx();
initChrome();
keepPlace();

subscribe((k, v) => { if (k === 'theme') { document.documentElement.dataset.theme = v; try { localStorage.setItem('clasp-theme', v); } catch {} } });

const parts = {
  nav: () => import('./sections/nav.js'), footer: () => import('./sections/footer.js'),
  hero: () => import('./sections/hero.js'), pip: () => import('./sections/pip.js'),
  music: () => import('./sections/music.js'),
  film: () => import('./sections/film.js'),
  explode: () => import('./sections/explode.js'), colors: () => import('./sections/colors.js'),
  preorder: () => import('./sections/preorder.js'), faq: () => import('./sections/faq.js'),
};
for (const [id, load] of Object.entries(parts)) {
  load().then((m) => { const el = document.getElementById(id); m.default(el); reveal(el); }).catch((e) => console.error('[clasp]', id, e));
}
// the device model starts downloading now, so it is ready when the scene is
const glb = fetch(glbUrl).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))));
glb.catch(() => {}); // reported by the scene, which then keeps the device built in code
const scene = () => import('./scene/index.js').then((m) => m.default(document.getElementById('stage'), glb)).catch((e) => { console.warn('[clasp] 3D off', e); document.body.classList.add('no-3d'); });
// building the 3D scene blocks the main thread, so wait until the loader has finished drawing (1.5s)
if (document.getElementById('loader')) setTimeout(scene, 1600); else scene();

const onScroll = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  document.documentElement.style.setProperty('--p', max > 0 ? (scrollY / max).toFixed(4) : '0');
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();
