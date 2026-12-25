// Pictures of the CLASP for the app, from the website's own model and studio light (website/src/scene).
//   node tools/device/render.mjs [folder with node_modules]     from app/; needs three and playwright, default ../website
// Writes device_black, device_white (screen off, see-through around it) and device_glass (its reflections, laid over the face as
// light), and prints where the screen is, for Device.kt.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.resolve(here, '../../../website'), mods = path.join(path.resolve(process.argv[2] || site), 'node_modules');
const out = path.resolve(here, '../../shared/src/commonMain/composeResources/drawable');
const { chromium } = await import(pathToFileURL(createRequire(path.join(mods, 'x.js')).resolve('playwright')).href).then((m) => m.default ?? m);

const page = `<!doctype html><script type="importmap">{"imports":{"three":"/m/three/build/three.module.js","three/":"/m/three/"}}</script><script type="module">
import * as THREE from 'three';
import { loadDevice, createDevice } from '/s/device.js'; import { studio } from '/s/studio.js'; import { COLORWAYS } from '/s/model.js';
const H = 1320, YAW = -.3, PAD = .012;
const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1;
const d = createDevice(new THREE.Texture(), r.capabilities.getMaxAnisotropy(), await loadDevice(fetch('/s/clasp.glb').then((x) => x.arrayBuffer())));
const scene = new THREE.Scene(), p = new THREE.PMREMGenerator(r); scene.environment = p.fromScene(studio()).texture; scene.add(d.root);
d.root.rotation.y = YAW; d.update(0, { intro: -1, t: 0 }); d.screenMat.color.setScalar(0); d.light(1.35); d.root.updateMatrixWorld(true);
// a long lens, so the round screen stays an even oval
const DIST = 14, cam = new THREE.PerspectiveCamera(1, 1, 1, 40); cam.position.z = DIST; cam.updateMatrixWorld(true);
const b = new THREE.Box2(), v = new THREE.Vector3(), flat = (q) => new THREE.Vector2(q.x, q.y).multiplyScalar(DIST / (DIST - q.z));
for (const o of Object.values(d.parts)) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) b.expandByPoint(flat(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld))); }
b.expandByScalar(PAD); const size = b.getSize(new THREE.Vector2()), W = Math.round(H * size.x / size.y);
const n = 1 / DIST; cam.projectionMatrix.makePerspective(b.min.x * n, b.max.x * n, b.max.y * n, b.min.y * n, 1, 40); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
const SS = 2; r.setSize(W * SS, H * SS, false); // drawn double and made smaller, for clean edges
const save = async (q) => { r.render(scene, cam); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(r.domElement, 0, 0, W, H); return c.toDataURL('image/webp', q).split(',')[1]; };
const pics = {}; d.parts.glass.visible = false;
for (const [name, way] of [['black', 'charcoal'], ['white', 'cream']]) { d.setColor(COLORWAYS[way], 1); pics['device_' + name] = await save(.92); }
for (const [k, o] of Object.entries(d.parts)) if (k !== 'glass') o.material = new THREE.MeshBasicMaterial({ colorWrite: false });
d.parts.glass.visible = true; r.setClearColor(0, 1); pics.device_glass = await save(.92);
const s = new THREE.Box2(), a = d.parts.screen.geometry.attributes.position; for (let i = 0; i < a.count; i++) s.expandByPoint(flat(v.fromBufferAttribute(a, i).applyMatrix4(d.parts.screen.matrixWorld)));
const X = (q) => (q - b.min.x) / size.x, Y = (q) => (b.max.y - q) / size.y;
window.done = { pics, place: { aspect: size.x / size.y, left: X(s.min.x), right: X(s.max.x), top: Y(s.max.y), bottom: Y(s.min.y), ringY: Y(.5) } };
</script>`;
const types = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, a) => {
  const u = new URL(q.url, 'http://x').pathname; if (u === '/') return a.setHeader('content-type', 'text/html').end(page);
  const f = u.startsWith('/m/') ? path.join(mods, u.slice(3)) : path.join(site, 'src/scene', u.slice(3));
  fs.readFile(f, (e, b) => (e ? a.writeHead(404).end() : a.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream').end(b)));
});
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
const browser = await chromium.launch({ args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=' + (process.platform === 'darwin' ? 'metal' : 'default')] });
try {
  const tab = await browser.newPage(); tab.on('pageerror', (e) => console.error(String(e))); tab.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  await tab.goto(`http://127.0.0.1:${server.address().port}/`); await tab.waitForFunction('window.done', null, { timeout: 60000 });
  const { pics, place } = await tab.evaluate('window.done'); fs.mkdirSync(out, { recursive: true });
  for (const [k, v] of Object.entries(pics)) { const f = path.join(out, `${k}.webp`); fs.writeFileSync(f, Buffer.from(v, 'base64')); console.log(k, fs.statSync(f).size); }
  console.log(place);
} finally { await browser.close(); server.close(); }
