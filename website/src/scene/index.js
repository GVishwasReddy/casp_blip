import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { get, subscribe, set, bump } from '../state.js';
import { createPipFace } from './pip-face.js';
import { createRig, deviceRect, isOn, layoutFor, shiftFor, D, FOV_HALF } from './rig.js';
import { createModel, COLORWAYS } from './model.js';
import { createDevice, loadDevice } from './device.js';
import { studio } from './studio.js';
import { onPixelResize } from '../lib/ui.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOW_POWER = REDUCED || navigator.connection?.saveData || (navigator.hardwareConcurrency || 8) <= 2;
const SECTIONS = ['hero', 'pip', 'music', 'film', 'explode', 'colors', 'faq', 'preorder'];
const WIDE = matchMedia('(min-aspect-ratio: 6/5)'); // the CSS switch to two columns. Not computed from the canvas: media queries count the scrollbar
const INTERACTIVE = 'button,a,input,textarea,select,summary,label,[role=button],[role=radio],[role=tab]';
const damp = (rate, dt) => (REDUCED ? 1 : 1 - Math.exp(-dt * rate));

// soft radial blob used for the contact shadow
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.5, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const WAIT = 1000; // ms the scene waits for the model file (its download began with the page) before it shows the built-in device

// glb: the model file as an ArrayBuffer promise, started early by main.js. If it is late, the device built in code (model.js) is
// shown until it arrives; if it fails, that device stays.
export default async function init(canvas, glb) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    throw new Error(`[clasp] 3D scene unavailable: ${err.message}`);
  }
  if (!renderer.getContext()) throw new Error('[clasp] 3D scene unavailable: no WebGL context');
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const face = createPipFace();
  const surround = (room, blur) => { const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(room, blur); p.dispose(); return rt; };
  // the model file as a finished device with its studio reflections, or null if it cannot be used
  const file = loadDevice(glb).then((parts) => ({
    model: createDevice(face.texture, renderer.capabilities.getMaxAnisotropy(), { ...parts, cheap: LOW_POWER }), env: surround(studio()),
  })).catch((e) => { console.warn('[clasp] model file unavailable, using the built-in device', e); return null; });
  let real = await Promise.race([file, new Promise((ok) => { setTimeout(ok, WAIT, null); })]);

  const scene = new THREE.Scene();
  const env = real ? real.env : surround(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  const KEY = new THREE.Vector3(1.6, 2.4, 3), key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.copy(KEY);
  const rim = new THREE.DirectionalLight(0xdfdfdf, 0.4); rim.position.set(-2.5, 1.5, -2.5);
  if (!real) scene.add(key, key.target, rim); // the model file is lit by its studio alone

  // canvas CSS size is the single source of truth (excludes the scrollbar, follows orientation and visual viewport)
  const view = { w: 1, h: 1, s: 1, u: 1, layout: 'wide' }; // see rig.js; filled by resize()
  const probe = document.createElement('i'); // 100svh in px: the bands in the CSS are svh, and phones hide their toolbar
  probe.style.cssText = 'position:fixed;top:0;width:0;height:100svh;visibility:hidden';
  document.body.append(probe);
  const camera = new THREE.PerspectiveCamera(32, view.w / view.h, 0.05, 60);
  const rig = createRig();
  let model = real ? real.model : createModel(face.texture, renderer.capabilities.getMaxAnisotropy());
  scene.add(model.root);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.5 }));
  shadow.rotation.x = -Math.PI / 2;
  const wall = shadow.clone(); wall.rotation.x = 0; // soft drop behind the device
  scene.add(shadow, wall);

  const tmp = new THREE.Color(), white = new THREE.Color('#ffffff');

  // ---- section tracking: the section with the largest visible area wins
  const area = {};
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) area[en.target.id] = en.isIntersecting ? en.intersectionRect.width * en.intersectionRect.height : 0;
    let best = get('section'), max = 0;
    for (const id of SECTIONS) if ((area[id] || 0) > max) { max = area[id]; best = id; }
    if (max > 0) set('section', best);
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  for (const id of SECTIONS) { const el = document.getElementById(id); if (el) io.observe(el); }

  // ---- interaction
  const pointer = { x: 0, y: 0 }; // NDC, +y up
  const smooth = { x: 0, y: 0 };
  const drag = { on: false, id: -1, x: 0, y: 0, sx: 0, sy: 0, t: 0, yaw: 0, pitch: 0, vy: 0, vp: 0, idle: 0 };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hitsModel = (e) => {
    ndc.set((e.clientX / view.w) * 2 - 1, -(e.clientY / view.h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return model.root.visible && ray.intersectObject(model.hit, false).length > 0;
  };
  const canDrag = () => ['hero', 'pip'].includes(get('section'));
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / view.w) * 2 - 1;
    pointer.y = -((e.clientY / view.h) * 2 - 1);
    if (!drag.on || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) getSelection()?.removeAllRanges();
    drag.yaw += dx * 0.008; drag.pitch = Math.max(-0.7, Math.min(0.7, drag.pitch + dy * 0.006));
    const dt = Math.max(0.008, (e.timeStamp - drag.t) / 1000); drag.t = e.timeStamp;
    drag.vy = dx * 0.008 / dt; drag.vp = dy * 0.006 / dt;
    model.swing(dx * 0.05, dy * 0.03);
  }, { passive: true });
  addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch' || e.target.closest?.(INTERACTIVE)) return;
    Object.assign(drag, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, vy: 0, vp: 0, idle: 0, down: e.timeStamp });
    if (canDrag()) { drag.on = true; drag.id = e.pointerId; }
  });
  const end = (e) => {
    const click = e.type === 'pointerup' && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6 && e.timeStamp - (drag.down || 0) < 400;
    if (drag.on && e.pointerId === drag.id) { drag.on = false; drag.yaw -= Math.PI * 2 * Math.round(drag.yaw / (Math.PI * 2)); }
    if (click && !e.target.closest?.(INTERACTIVE) && hitsModel(e)) bump('pet');
  };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
  addEventListener('dblclick', (e) => { if (!e.target.closest?.(INTERACTIVE) && hitsModel(e)) bump('shake'); });
  subscribe((k) => { if (k === 'shake' || k === 'pet' || k === 'notify') model.kick(k); });

  // pixel ratio: min(dpr, 2), 1.5 on low power, and a ~8.5MP budget so TV / 4K panes stay cheap
  const resize = () => {
    if (!canvas.clientWidth) return;
    view.w = canvas.clientWidth; view.h = canvas.clientHeight;
    view.s = probe.clientHeight || view.h;
    view.u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16; // --u, see tokens.css
    view.layout = !WIDE.matches ? 'stack' : layoutFor(view.w, view.s) === 'land' ? 'land' : 'wide';
    const dpr = Math.min(window.devicePixelRatio || 1, LOW_POWER ? 1.5 : 2);
    renderer.setPixelRatio(Math.max(1, Math.min(dpr, Math.sqrt(8.5e6 / (view.w * view.h)))));
    renderer.setSize(view.w, view.h, false);
    camera.aspect = view.w / view.h;
    camera.updateProjectionMatrix();
    // setSize clears the canvas, so draw again before this frame is shown, with the device already in its new place
    first = true;
    if (started) { cancelAnimationFrame(raf); tick(performance.now()); } else start();
  };

  // ---- frame state
  const cur = { cam: new THREE.Vector3(0, 0, 5), look: new THREE.Vector3(), pos: new THREE.Vector3(), rot: new THREE.Euler(), scale: 1 };
  const tg = new THREE.Vector3();
  let first = true, t = 0, started = false;
  // hold the device hidden until the loader finishes (clasp:ready / html.is-ready); 6s safety fallback
  let waiting = !REDUCED && !document.documentElement.classList.contains('is-ready');
  const release = () => { waiting = false; };
  if (waiting) { addEventListener('clasp:ready', release, { once: true }); setTimeout(release, 6000); }
  // build shaders off the main thread before showing the device, so the first intro frames do not stall
  let compiled = false;
  const built = renderer.compileAsync(scene, camera).catch(() => {}).then(() => { compiled = true; });
  let exposure = 1.05, rimI = 0.4, level = 1.35, lastScroll = scrollY;
  let host = 'hero'; // the section the device belongs to
  const els = SECTIONS.map((id) => document.getElementById(id));
  const box = (id) => els[SECTIONS.indexOf(id)].getBoundingClientRect();
  let last = performance.now(), raf = 0, onScreen = true;

  const tick = (now) => {
    raf = 0;
    if (document.hidden || !onScreen) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
    last = now; t += dt;
    const dark = get('theme') === 'dark';
    const section = get('section');
    const kDamp = damp(6, dt);

    // colour, exposure, light by theme
    model.setColor(COLORWAYS[get('colorway')] || COLORWAYS.charcoal, damp(5, dt));
    exposure += ((dark ? 0.9 : 1.0) - exposure) * damp(4, dt);
    rimI += ((dark ? 0.9 : 0.35) - rimI) * damp(4, dt);
    rim.color.lerp(tmp.set(dark ? '#b6b6b6' : '#ffffff'), kDamp);
    key.color.lerp(white, kDamp);
    renderer.toneMappingExposure = exposure; rim.intensity = rimI;
    if (real) renderer.toneMappingExposure = 1; else scene.environmentIntensity = dark ? 0.55 : 1;

    // scroll -> pendulum
    const dS = scrollY - lastScroll; lastScroll = scrollY;
    model.swing(Math.max(-60, Math.min(60, dS)) * 0.05);

    // rig: ease camera + model to the section anchor
    const { layout } = view;
    let next = isOn(section, layout) ? section : host;
    // stacked: the section whose top band is nearest the screen, so the device scrolls in with it
    if (layout === 'stack') next = SECTIONS.filter((id) => isOn(id, layout)).reduce((a, b) => (Math.abs(box(b).top) < Math.abs(box(a).top) ? b : a));
    if (!isOn(next, layout)) next = 'hero';
    if (next !== host) { host = next; if (layout === 'stack') cur.scale *= 0.6; }
    const tr = rig.target(camera.aspect, host, 0, view);
    const kc = damp(3.2, dt), km = damp(4.5, dt);
    cur.cam.lerp(tg.set(tr.cam.x, tr.cam.y, tr.cam.z), first ? 1 : kc);
    cur.look.lerp(tg.set(tr.look.x, tr.look.y, tr.look.z), first ? 1 : kc);
    const k2 = first ? 1 : km;
    cur.pos.lerp(tg.set(tr.pos.x, tr.pos.y, tr.pos.z), k2);
    cur.rot.x += (tr.rot.x - cur.rot.x) * k2; cur.rot.y += (tr.rot.y - cur.rot.y) * k2; cur.rot.z += (tr.rot.z - cur.rot.z) * k2;
    cur.scale += (Math.max(tr.scale, 1e-4) - cur.scale) * k2;
    first = false;
    camera.position.copy(cur.cam); camera.lookAt(cur.look);

    // wide: the run of neighbouring sections that all show the device
    let from = SECTIONS.indexOf(host), to = from;
    while (layout !== 'stack' && from > 0 && isOn(SECTIONS[from - 1], layout)) from--;
    while (layout !== 'stack' && to < SECTIONS.length - 1 && isOn(SECTIONS[to + 1], layout)) to++;
    const dy = shiftFor(layout, deviceRect(view, tr), box(SECTIONS[from]).top, box(SECTIONS[to]).bottom);
    const y = cur.pos.y - dy * ((2 * D * Math.tan(FOV_HALF)) / view.h);

    // drag with inertia, slow return to the rig pose
    if (!drag.on) {
      drag.idle += dt;
      if (!REDUCED) { drag.yaw += drag.vy * dt; drag.pitch += drag.vp * dt; }
      const decay = Math.exp(-dt * 3.5); drag.vy *= decay; drag.vp *= decay;
      if (drag.idle > 1.2 || !canDrag()) { const kr = damp(1.4, dt); drag.yaw -= drag.yaw * kr; drag.pitch -= drag.pitch * kr; }
    }
    smooth.x += (pointer.x - smooth.x) * kDamp; smooth.y += (pointer.y - smooth.y) * kDamp;
    const par = REDUCED ? 0 : 1;
    const float = REDUCED ? 0 : Math.sin(t * 1.1) * 0.012;
    const root = model.root;
    root.position.set(cur.pos.x, y + float * cur.scale, cur.pos.z);
    root.rotation.set(cur.rot.x + drag.pitch - smooth.y * 0.08 * par, cur.rot.y + drag.yaw + smooth.x * 0.12 * par, cur.rot.z);
    root.scale.setScalar(cur.scale);
    root.visible = cur.scale > 0.004 && !waiting && compiled;
    key.target.position.copy(root.position); key.position.copy(root.position).add(KEY);
    model.update(dt, { e: 0, intro: -1, t });
    level += ((dark ? 1.35 : 1.5) - level) * damp(4, dt);
    model.light?.(level); // after root is placed

    // the lit disc behind the device in Colors stays centred on it and fades in as that section arrives (colors.css)
    const cb = box('colors');
    if (layout !== 'stack' && cb.top < view.h && cb.bottom > -view.h * 0.4) {
      const r = deviceRect(view, { pos: { x: cur.pos.x, y }, scale: cur.scale }), st = els[SECTIONS.indexOf('colors')].style;
      st.setProperty('--disc-x', `${((r.l + r.r) / 2).toFixed(1)}px`);
      st.setProperty('--disc-y', `${((r.t + r.b) / 2 - cb.top).toFixed(1)}px`);
      st.setProperty('--lit', Math.min(1, Math.max(0, 1 - (cb.top / view.h - 0.1) / 0.5)).toFixed(3));
    }

    // shadow + wall blob follow the device
    const s = cur.scale, fade = Math.min(1, s * 2);
    shadow.visible = wall.visible = root.visible;
    shadow.position.set(cur.pos.x, y - 0.66 * s, 0.05); // just under the round body, whose lowest point is -0.5
    shadow.scale.set(1.3 * s, 0.7 * s, 1); shadow.material.opacity = (dark ? 0.35 : 0.3) * fade;
    wall.position.set(cur.pos.x + 0.03 * s, y - 0.04 * s, -0.4 * s);
    wall.scale.set(1.5 * s, 1.5 * s, 1); wall.material.opacity = (dark ? 0.25 : 0.12) * fade;

    if (root.visible) face.update(dt * 1000, now, pointer);

    renderer.render(scene, camera);
    if (!started) { started = true; document.documentElement.dataset.sceneReady = ''; }
  };

  const start = () => { if (raf || document.hidden || !onScreen) return; last = performance.now(); raf = requestAnimationFrame(tick); };
  document.addEventListener('visibilitychange', start);
  new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; start(); }).observe(canvas);
  resize();
  onPixelResize(canvas, resize);

  // a late model file takes the built-in device's place, in the same pose, once its shaders are ready
  if (!real) file.then(async (late) => {
    if (!late) return;
    const stage = new THREE.Scene(); stage.environment = late.env.texture; stage.add(late.model.root);
    await built; // three.js is still polling the first device's shaders until then: disposing them early would leave it waiting for good
    await renderer.compileAsync(stage, camera);
    const old = model;
    late.model.setColor(COLORWAYS[get('colorway')] || COLORWAYS.charcoal, 1);
    late.model.update(10, { intro: -1, t }); // screen already on
    scene.remove(old.root, key, key.target, rim); scene.add(late.model.root);
    scene.environment = late.env.texture; scene.environmentIntensity = 1;
    model = late.model; real = late;
    old.root.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); });
    env.dispose();
  }).catch((e) => console.warn('[clasp] keeping the built-in device', e));
}
