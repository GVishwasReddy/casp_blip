// Offline renderer for the welcome video: a walker with the real CLASP model on a backpack, or (?keys) on keys in hand,
// an orbit, then a push-in that ends on the exact pose src/walk.js hands to the live canvas.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createModel, COLORWAYS } from '../../src/scene/model.js';
import { createPipFace } from '../../src/scene/pip-face.js';
import { FOV_HALF } from '../../src/scene/rig.js';
import { FRAC } from '../../src/walk-frac.js';

const q = new URLSearchParams(location.search);
const W = +q.get('w') || 1600, H = +q.get('h') || 900;
const BG = '#FFFFFF'; // --bg, light theme
const KEYS = q.has('keys');
const TAN = Math.tan(FOV_HALF);

const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
gl.setSize(W, H, false);
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 1;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
const out = document.getElementById('out'); out.width = W; out.height = H;
const x2d = out.getContext('2d');

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
// same lights as scene/index.js (light theme)
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.6, 2.4, 3);
const rim = new THREE.DirectionalLight(0xffffff, 0.35); rim.position.set(-2.5, 1.5, -2.5);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
scene.add(key, rim);
const camera = new THREE.PerspectiveCamera(32, W / H, 0.02, 80);

const mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// meshes modelled in Sculta (props.sculta); "segment__detail" names are grouped by segment
const glb = await new GLTFLoader().loadAsync('./props.glb');
const nodes = [...glb.scene.children];
const part = (parent, seg, x = 0, y = 0, z = 0) => {
  const g = group(parent, x, y, z);
  for (const n of nodes.filter((o) => o.name.startsWith(seg + '__'))) {
    const c = n.clone();
    c.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    g.add(c);
  }
  if (!g.children.length) throw new Error(`no parts named ${seg}__*`);
  return g;
};
const STRAP = mat('#1E1A17', 0.6);

// walker faces -z, so the backpack faces +z: the final camera then looks down -z exactly like the live site
const person = group(scene);
const body = group(person);
part(body, 'torso');
if (!KEYS) part(body, 'pack');
part(body, 'head', 0, 1.66, 0);
const leg = (s) => {
  const hip = part(body, 'thigh', 0.088 * s, 0.9, 0);
  return { hip, knee: part(hip, 'shin', 0, -0.43, 0) };
};
const arm = (s) => {
  const sh = part(body, 'uarm', 0.235 * s, 1.37, 0);
  sh.rotation.z = 0.09 * s;
  return { sh, el: part(sh, 'farm', 0, -0.28, 0) };
};
const legs = [leg(-1), leg(1)], arms = [arm(-1), arm(1)];
if (KEYS) arms[1].sh.rotation.z = 0.16; // hand clear of the hip
const grip = group(arms[1].el, 0, -0.3, 0);

// a street that scrolls past (the walker stays on the spot); fog hides where it wraps
scene.fog = new THREE.Fog(BG, 14, 26);
const flat = (w, h, c, y, x = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(c, 1)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, 0); m.receiveShadow = true; scene.add(m); return m; };
const flats = [flat(60, 60, '#D9B98C', -0.004), flat(4.4, 60, '#EBD3AC', 0), flat(0.14, 60, '#FFF1DA', 0.002, 2.2), flat(0.14, 60, '#FFF1DA', 0.002, -2.2)];
const SPAN = 30, props = [];
const prop = (g, z) => props.push({ g, z });
for (let i = 0; i < 20; i++) prop(add(scene, new THREE.PlaneGeometry(4.4, 0.025).rotateX(-Math.PI / 2), mat('#D6BA8F', 1), 0, 0.003, 0), i * 1.5);
const tint = (g, name, c) => g.traverse((o) => { if (o.material?.name === name) { o.material = o.material.clone(); o.material.color.set(c); } });
const WALLS = ['#F6C9A8', '#BFE3D0', '#F7DE9C', '#C9DCF2', '#F4C1CF', '#E9D3B6'], AWN = ['#FF5A3C', '#2E8C9E', '#E8458A', '#3A5BA0', '#2FA372', '#D98A1F'];
for (let i = 0; i < 12; i++) {
  const side = i % 2 ? 1 : -1, k = (i >> 1) + (side > 0 ? 3 : 0);
  const h = part(scene, 'house', 8.6 * side, 0, 0);
  h.rotation.y = side > 0 ? 0 : Math.PI;
  h.scale.y = 1 + (k % 3) * 0.16;
  tint(h, 'wall', WALLS[k % 6]); tint(h, 'awning', AWN[(k + 2) % 6]);
  prop(h, (i >> 1) * 5);
}
const LEAF = ['#48B98A', '#F2B630', '#E87BA8', '#6FBF5F'];
for (let i = 0; i < 8; i++) {
  const t = part(scene, 'tree', i % 2 ? 6.3 : -6.3, 0, 0);
  tint(t, 'leaf', LEAF[i % 4]);
  prop(t, i * 3.75);
}
for (let i = 0; i < 4; i++) prop(part(scene, 'lamp', i % 2 ? 6.0 : -6.0, 0, 0), i * 7.5 + 1.9);
for (let i = 0; i < 2; i++) { const g = part(scene, 'bench', i ? 6.1 : -6.1, 0, 0); g.rotation.y = i ? 0 : Math.PI; prop(g, i * 15 + 9); }

// the real device, clipped to the backpack
const face = createPipFace();
const model = createModel(face.texture, gl.capabilities.getMaxAnisotropy());
model.setColor(COLORWAYS.charcoal, 1);
const S = 0.17;
const HOME = new THREE.Vector3(0, 1.2 - 0.19 * S, 0.34);
const hang = group(scene); // pivot at the top of the keyring
const holder = group(hang);
holder.add(model.root);
model.root.scale.setScalar(S);
model.root.position.y = -0.65 * S;
for (let i = 0; i < 60; i++) { face.update(33, i * 33, { x: 0, y: 0 }); model.update(0.05, { e: 0, intro: -1, t: 0 }); }
if (!KEYS) add(body, new THREE.TorusGeometry(0.014, 0.005, 8, 20), STRAP, 0, HOME.y + 0.65 * S, 0.325);

// brass and nickel keys behind the device, fanned out past its sides (same pair as the film section)
const keys = group(hang);
const key3d = (color, angle, z) => {
  const m = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.32 });
  const k = group(keys, 0, -0.008, z);
  k.rotation.z = angle;
  add(k, new THREE.TorusGeometry(0.022, 0.009, 10, 28), m, 0, -0.028, 0);
  add(k, new THREE.BoxGeometry(0.014, 0.085, 0.005), m, 0, -0.09, 0);
  for (const [y, w] of [[-0.098, 0.014], [-0.116, 0.02], [-0.128, 0.012]]) add(k, new THREE.BoxGeometry(w, 0.008, 0.005), m, 0.007 + w / 2, y, 0);
};
if (KEYS) { key3d('#d8b457', -0.85, -0.016); key3d('#c9ccd2', 0.8, -0.024); }

// top of the keyring when the walker has stopped
const REST = new THREE.Vector3(0, HOME.y + 0.65 * S, HOME.z);
if (KEYS) {
  arms[1].el.rotation.x = 0.25;
  scene.updateMatrixWorld(true);
  grip.getWorldPosition(REST);
}

const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const SECONDS = 8;

function pose(u) {
  const t = u * SECONDS;
  // walking slows to a stop as the camera arrives, so the last frame is still
  const stop = ease(0.62, 0.86, u), amp = 1 - stop;
  const tc = Math.min(t, 0.86 * SECONDS);
  const phase = (tc - Math.max(0, tc - 0.62 * SECONDS) ** 2 / (2 * 0.24 * SECONDS)) * 6.2; // integral of the slowing pace
  const sw = Math.sin(phase);
  legs.forEach((l, i) => { const s = i ? -sw : sw; l.hip.rotation.x = s * 0.5 * amp; l.knee.rotation.x = -Math.max(0, Math.sin(phase + (i ? Math.PI : 0) + 1.6)) * 0.85 * amp; });
  arms.forEach((a, i) => { const s = (i ? sw : -sw) * (KEYS && i ? 0.45 : 1); a.sh.rotation.x = s * 0.42 * amp; a.el.rotation.x = 0.25 + Math.max(0, s) * 0.35 * amp; });
  const bob = Math.abs(Math.cos(phase)) * 0.03 * amp;
  body.position.y = bob;
  const travel = phase * 0.19;
  for (const p of props) p.g.position.z = ((p.z + travel) % SPAN) - SPAN / 2;

  if (KEYS) { scene.updateMatrixWorld(true); grip.getWorldPosition(hang.position); } else hang.position.set(0, REST.y + bob, REST.z);
  hang.rotation.z = Math.sin(phase * 0.5 + 0.7) * 0.22 * amp;

  // orbit from front three-quarter all the way round to straight behind, then push in on the keychain
  const orbit = ease(0, 0.66, u), zoom = ease(0.56, 0.9, u);
  const ang = THREE.MathUtils.lerp(-Math.PI * 1.2, 0, orbit);
  const r = THREE.MathUtils.lerp(5.2, 2.6, orbit);
  const dEnd = S / (FRAC(W, H) * 2 * TAN * (W / H));
  const centre = new THREE.Vector3(REST.x, REST.y - 0.46 * S, REST.z);
  const look = new THREE.Vector3(0, 1.0, 0).lerp(centre, zoom);
  const from = new THREE.Vector3(Math.sin(ang) * r, THREE.MathUtils.lerp(1.15, 1.6, orbit), Math.cos(ang) * r);
  camera.position.copy(from).lerp(new THREE.Vector3(centre.x, centre.y, centre.z + dEnd), zoom);
  camera.lookAt(look);
}

window.renderFrame = (u) => {
  pose(u);
  const fade = ease(0.8, 0.96, u); // world dissolves into the page background, the keychain stays
  // street pass keeps colours saturated; the keychain pass uses the live site's ACES so the handoff matches
  const draw = (alpha) => { x2d.globalAlpha = alpha; x2d.drawImage(gl.domElement, 0, 0); };
  x2d.globalAlpha = 1; x2d.fillStyle = BG; x2d.fillRect(0, 0, W, H);
  if (fade < 1) { gl.toneMapping = THREE.NeutralToneMapping; gl.render(scene, camera); draw(1 - fade); gl.toneMapping = THREE.ACESFilmicToneMapping; }
  if (fade > 0) {
    const hidden = [person, keys, ...flats, ...props.map((p) => p.g)];
    hidden.forEach((o) => { o.visible = false; });
    gl.render(scene, camera); draw(fade);
    hidden.forEach((o) => { o.visible = true; });
  }
  return out.toDataURL('image/png').slice(22);
};
window.ready = true;
