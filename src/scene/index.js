import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { get, subscribe, set, bump } from '../state.js';
import { createPipFace } from './pip-face.js';
import { createRig } from './rig.js';
import { createModel, COLORWAYS } from './model.js';
import { createTiles } from './tiles.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOW_POWER = REDUCED || navigator.connection?.saveData || (navigator.hardwareConcurrency || 8) <= 2;
const SECTIONS = ['hero', 'pip', 'music', 'film', 'explode', 'colors', 'preorder', 'faq'];
const PARTS = ['glass', 'screen', 'pcb', 'battery', 'shell'];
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

function createDust(renderer) {
  const N = 48, pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    pos.set([(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3], i * 3);
    seed.set([0.3 + Math.random(), Math.random() * 3, Math.random(), 0.5 + Math.random()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uFocus: { value: 4 }, uColor: { value: new THREE.Color('#9a8f84') }, uAlpha: { value: 0.5 } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime, uScale, uFocus; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(position.y + 1.5 + uTime * 0.03 * aSeed.x, 3.0) - 1.5;
        p.x += sin(uTime * 0.25 * aSeed.x + aSeed.y * 2.0) * 0.15;
        p.z += cos(uTime * 0.2 * aSeed.z + aSeed.y) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float blur = abs(-mv.z - uFocus) / 3.0;
        gl_PointSize = clamp(0.014 * aSeed.w * (1.0 + blur * 1.6) * uScale / -mv.z, 1.0, 40.0);
        vA = (1.0 / (1.0 + blur * 2.2)) * smoothstep(0.0, 0.3, 1.5 - abs(p.y));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, d)) * vA * uAlpha; gl_FragColor = vec4(uColor, a); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return { pts, m };
}

export default function init(canvas) {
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

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.6, 2.4, 3);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 0.4); rim.position.set(-2.5, 1.5, -2.5);
  scene.add(key, rim);

  // canvas CSS size is the single source of truth (excludes the scrollbar, follows orientation and visual viewport)
  const view = { w: canvas.clientWidth || innerWidth, h: canvas.clientHeight || innerHeight };
  const camera = new THREE.PerspectiveCamera(32, view.w / view.h, 0.05, 60);
  const face = createPipFace();
  const rig = createRig();
  const model = createModel(face.texture, renderer.capabilities.getMaxAnisotropy());
  scene.add(model.root);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.5 }));
  shadow.rotation.x = -Math.PI / 2;
  const wall = shadow.clone(); wall.rotation.x = 0; // soft drop behind the device
  scene.add(shadow, wall);

  const dust = createDust(renderer);
  scene.add(dust.pts);

  const tiles = LOW_POWER ? null : createTiles(face.texture);
  if (tiles) scene.add(tiles.mesh);

  // pop colours from the css tokens (re-read when the theme changes), with the token hexes as fallback
  const POP = { '--c-yellow': '#FFC83D', '--c-mint': '#2ED8A3', '--c-sky': '#4CC2FF', '--c-pink': '#FF7BB5', '--accent': '#FF5A3C' };
  const pop = { ...POP };
  let popTheme = '';
  const readPop = () => {
    const cs = getComputedStyle(document.documentElement);
    for (const k in POP) pop[k] = cs.getPropertyValue(k).trim() || POP[k];
    tiles?.setPalette([pop['--c-yellow'], pop['--c-mint'], pop['--c-sky'], pop['--c-pink']]);
  };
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
  let velEvt = 0; // pointer speed feeding the tile blur
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / view.w) * 2 - 1;
    pointer.y = -((e.clientY / view.h) * 2 - 1);
    velEvt = Math.min(1, velEvt + Math.hypot(e.movementX || 0, e.movementY || 0) / 400);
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
    view.w = canvas.clientWidth || innerWidth; view.h = canvas.clientHeight || innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, LOW_POWER ? 1.5 : 2);
    renderer.setPixelRatio(Math.max(1, Math.min(dpr, Math.sqrt(8.5e6 / (view.w * view.h)))));
    renderer.setSize(view.w, view.h, false);
    camera.aspect = view.w / view.h;
    camera.updateProjectionMatrix();
    dust.m.uniforms.uScale.value = renderer.getPixelRatio() * view.h * 0.5;
    if (!raf) start(); // paint the new size even if idle
  };
  new ResizeObserver(resize).observe(canvas);
  addEventListener('orientationchange', () => requestAnimationFrame(resize));

  // ---- frame state
  const cur = { cam: new THREE.Vector3(0, 0, 5), look: new THREE.Vector3(), pos: new THREE.Vector3(), rot: new THREE.Euler(), scale: 1 };
  const tg = new THREE.Vector3();
  let first = true, e = 0, t = 0, intro = REDUCED ? -1 : 0, started = false;
  // hold the device hidden until the loader finishes (clasp:ready / html.is-ready); 6s safety fallback
  let waiting = !REDUCED && !document.documentElement.classList.contains('is-ready');
  const release = () => { waiting = false; };
  if (waiting) { addEventListener('clasp:ready', release, { once: true }); setTimeout(release, 6000); }
  let exposure = 1.05, rimI = 0.4, lastScroll = scrollY, show = 0, spin = 0, vel = REDUCED ? 0 : 1;
  const pxOut = { x: 0, y: 0 }, lastPx = {};
  let last = performance.now(), raf = 0, onScreen = true;

  const tick = (now) => {
    raf = 0;
    if (document.hidden || !onScreen) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now; t += dt;
    const dark = get('theme') === 'dark';
    const section = get('section');
    const kDamp = damp(6, dt);

    // colour, exposure, light by theme
    model.setColor(COLORWAYS[get('colorway')] || COLORWAYS.charcoal, damp(5, dt));
    exposure += ((dark ? 0.9 : 1.0) - exposure) * damp(4, dt);
    rimI += ((dark ? 0.9 : 0.35) - rimI) * damp(4, dt);
    if (popTheme !== (dark ? 'd' : 'l')) { popTheme = dark ? 'd' : 'l'; requestAnimationFrame(readPop); }
    // rim: sky blue in dark (cool edge on #0F1318), faint pink-white on the warm cream light page
    rim.color.lerp(tmp.set(dark ? pop['--c-sky'] : pop['--c-pink']).lerp(white, dark ? 0.45 : 0.7), kDamp);
    key.color.lerp(tmp.set(dark ? '#ffffff' : '#fff3e2'), kDamp);
    renderer.toneMappingExposure = exposure; rim.intensity = rimI;
    scene.environmentIntensity = dark ? 0.55 : 1;

    // intro: parts assemble over ~1s after the first frame
    if (waiting) intro = 0; else if (intro >= 0) { intro += dt; if (intro > 1.2) intro = -1; }
    e += (Math.min(1, Math.max(0, Number(get('explode')) || 0)) - e) * kDamp;

    // scroll -> pendulum + tile velocity
    const dS = scrollY - lastScroll; lastScroll = scrollY;
    model.swing(Math.max(-60, Math.min(60, dS)) * 0.05);
    const velT = Math.min(1, Math.abs(dS) / 40 + velEvt * 0.6); velEvt *= 0.9;
    vel += (velT - vel) * (velT > vel ? damp(25, dt) : damp(3.5, dt));

    // rig: ease camera + model to the section anchor
    const tr = rig.target(camera.aspect, section, get('explode'), view);
    const kc = damp(3.2, dt), km = damp(4.5, dt);
    cur.cam.lerp(tg.set(tr.cam.x, tr.cam.y, tr.cam.z), first ? 1 : kc);
    cur.look.lerp(tg.set(tr.look.x, tr.look.y, tr.look.z), first ? 1 : kc);
    const k2 = first ? 1 : km;
    cur.pos.lerp(tg.set(tr.pos.x, tr.pos.y, tr.pos.z), k2);
    cur.rot.x += (tr.rot.x - cur.rot.x) * k2; cur.rot.y += (tr.rot.y - cur.rot.y) * k2; cur.rot.z += (tr.rot.z - cur.rot.z) * k2;
    cur.scale += (Math.max(tr.scale, 1e-4) - cur.scale) * k2;
    first = false;
    camera.position.copy(cur.cam); camera.lookAt(cur.look);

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
    root.position.set(cur.pos.x, cur.pos.y + float * cur.scale, cur.pos.z);
    root.rotation.set(cur.rot.x + drag.pitch - smooth.y * 0.08 * par, cur.rot.y + drag.yaw + smooth.x * 0.12 * par, cur.rot.z);
    root.scale.setScalar(cur.scale);
    root.visible = cur.scale > 0.004 && !waiting;

    model.update(dt, { e, intro, t });

    // shadow + wall blob follow the device
    const s = cur.scale, fade = (1 - 0.7 * e) * Math.min(1, s * 2);
    shadow.visible = wall.visible = root.visible;
    shadow.position.set(cur.pos.x, cur.pos.y - 0.42 * s, 0.05);
    shadow.scale.set(1.3 * s, 0.7 * s, 1); shadow.material.opacity = (dark ? 0.35 : 0.3) * fade;
    wall.position.set(cur.pos.x + 0.03 * s, cur.pos.y - 0.04 * s, -0.4 * s);
    wall.scale.set(1.5 * s, 0.8 * s, 1); wall.material.opacity = (dark ? 0.25 : 0.12) * fade;

    // dust: stays put under reduced motion
    const du = dust.m.uniforms;
    if (!REDUCED) du.uTime.value = t;
    du.uFocus.value = cur.cam.length();
    du.uColor.value.set(dark ? tmp.set(pop['--c-sky']).lerp(white, 0.6) : tmp.set(pop['--c-yellow']).lerp(new THREE.Color('#7a5a2a'), 0.55)); du.uAlpha.value = dark ? 0.55 : 0.5;

    // tiles: only hero/pip, wide layouts; tumble + RGB split follow scroll/pointer speed
    if (tiles) {
      const want = e < 0.05 ? tr.tiles : 0; // rig allows the ring in wide layouts only
      show += (want - show) * damp(3, dt);
      const m = tiles.mesh, u = tiles.uniforms;
      m.visible = show > 0.01 && root.visible;
      spin += dt * 0.22 + dS * 0.004;
      u.uSpin.value = spin; u.uVel.value = vel; u.uShow.value = show;
      m.position.copy(root.position); m.scale.setScalar(cur.scale);
      m.rotation.set(0.12 - smooth.y * 0.1 * par, smooth.x * 0.15 * par, 0);
    }

    face.update(dt * 1000, now, pointer);

    // projected part positions for the annotated explosion
    if (section === 'explode') {
      scene.updateMatrixWorld(); camera.updateMatrixWorld();
      const st = document.documentElement.style;
      for (const n of PARTS) {
        model.project(n, camera, pxOut, view.w, view.h);
        const x = Math.round(pxOut.x * 2) / 2, y = Math.round(pxOut.y * 2) / 2;
        if (lastPx[n + 'x'] !== x) { lastPx[n + 'x'] = x; st.setProperty(`--part-${n}-x`, `${x}px`); }
        if (lastPx[n + 'y'] !== y) { lastPx[n + 'y'] = y; st.setProperty(`--part-${n}-y`, `${y}px`); }
      }
    }

    renderer.render(scene, camera);
    if (!started) { started = true; document.documentElement.dataset.sceneReady = ''; }
  };

  const start = () => { if (raf || document.hidden || !onScreen) return; last = performance.now(); raf = requestAnimationFrame(tick); };
  document.addEventListener('visibilitychange', start);
  new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; start(); }).observe(canvas);
  resize();
  start();
}
