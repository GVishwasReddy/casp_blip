// Procedural Clasp device. Built in millimetres (body 66 x 34 x 12), wrapped so the body is 1.0 world unit wide.
// Hierarchy: root (rig pose, set by index.js) > wobble (shake/notify/pet jiggle) > inner (MM scale) > parts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const MM = 1 / 66;
export const COLORWAYS = { charcoal: '#2a2a2d', cream: '#efe6d6', coral: '#ff6b57' };
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// z offsets (mm) at explode = 1, front to back
const EXPLODE = { glass: 46, screen: 27, pcb: 8, battery: -14, shell: -38 };
const SCREW_XY = [[28.6, 12.4], [-28.6, 12.4], [28.6, -12.4], [-28.6, -12.4]];
// intro start offsets [x, y, z] mm, rotation z, delay s (each part takes 0.65s, total ~1s)
const INTRO = {
  glass: [0, 8, 70, 0.25, 0.3],
  screen: [0, 0, 44, -0.2, 0.2],
  pcb: [0, -16, 24, 0.2, 0.1],
  battery: [30, 0, -18, -0.3, 0.05],
  shell: [0, 0, -64, 0, 0],
};
// anchor (local to each part, mm) used for the projected label positions
const ANCHOR = { glass: [26, 0, 5.3], screen: [26, 0, 2.4], pcb: [26, 0, 0.8], battery: [26, 0, -0.9], shell: [26, 0, -4] };


// ---- procedural textures: no image files, so the detail costs nothing to download
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function canvasTex(w, h, draw, aniso, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
// circuit board top: solder-mask green, copper traces, vias, pads, silkscreen, antenna meander. bump = true draws height only.
function drawBoard(x, W, H, bump) {
  const S = W / 54, r = rng(7);
  const X = (mm) => (mm + 27) * S, Y = (mm) => (13 - mm) * S;
  x.fillStyle = bump ? '#000' : '#1a5a3f'; x.fillRect(0, 0, W, H);
  x.lineCap = x.lineJoin = 'round';
  x.strokeStyle = bump ? '#fff' : '#2d8a63'; x.lineWidth = 0.22 * S;
  for (let i = 0; i < 90; i++) {
    let px = Math.round((r() * 50 - 25)), py = Math.round((r() * 22 - 11));
    x.beginPath(); x.moveTo(X(px), Y(py));
    for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) {
      const d = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1]][Math.floor(r() * 6)], L = 2 + Math.floor(r() * 7);
      px += d[0] * L; py += d[1] * L; x.lineTo(X(px), Y(py));
    }
    x.stroke();
    x.fillStyle = bump ? '#fff' : '#c9a24a'; x.beginPath(); x.arc(X(px), Y(py), 0.45 * S, 0, 7); x.fill(); // via
  }
  x.strokeStyle = bump ? '#fff' : '#c9a24a'; x.lineWidth = 0.3 * S; x.beginPath(); // antenna meander
  x.moveTo(X(-26.5), Y(-4));
  for (let i = 0; i < 8; i++) { const xx = -26.5 + i * 0.65; x.lineTo(X(xx), Y(i % 2 ? -4 : 6)); x.lineTo(X(xx + 0.65), Y(i % 2 ? -4 : 6)); }
  x.stroke();
  if (bump) return;
  x.fillStyle = '#e6e9e4'; x.strokeStyle = '#e6e9e4'; x.lineWidth = 0.12 * S;
  x.font = `${1.6 * S}px ui-monospace, Menlo, monospace`; x.fillText('CLASP-S3  REV B', X(2), Y(-10.5));
  x.font = `${1.1 * S}px ui-monospace, Menlo, monospace`; x.fillText('BAT+  BAT-', X(14), Y(-11.6)); x.fillText('SDA SCL 3V3 GND', X(-5), Y(11.6));
  x.strokeRect(X(-21.8), Y(7.4), 15.6 * S, 13 * S); x.strokeRect(X(3), Y(7.2), 6.6 * S, 6.4 * S); // outlines under the big parts
  for (const [mx, my] of [[-24.5, -11], [-22.5, -11], [22, 11], [24, 11]]) { x.beginPath(); x.arc(X(mx), Y(my), 0.5 * S, 0, 7); x.stroke(); }
}
function drawBattery(x, W, H) {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#565b69'); g.addColorStop(0.5, '#3f4350'); g.addColorStop(1, '#30333d');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#e9ebef'; x.beginPath(); x.roundRect(W * 0.17, H * 0.17, W * 0.66, H * 0.66, 10); x.fill();
  x.fillStyle = '#1c1f26'; x.font = `700 ${H * 0.13}px system-ui, sans-serif`; x.fillText('Li-Po  3.7 V', W * 0.21, H * 0.37);
  x.font = `500 ${H * 0.085}px ui-monospace, Menlo, monospace`; x.fillText('400 mAh  1.48 Wh', W * 0.21, H * 0.52); x.fillText('PCM protected  RoHS', W * 0.21, H * 0.64);
  const r = rng(3); for (let i = 0, bx = W * 0.5; i < 34; i++) { const w = 1 + r() * 3.4; x.fillRect(bx, H * 0.7, w, H * 0.1); bx += w + 1.5 + r() * 2; }
  x.fillStyle = '#e0a526'; x.beginPath(); x.moveTo(W * 0.73, H * 0.27); x.lineTo(W * 0.8, H * 0.27); x.lineTo(W * 0.765, H * 0.2); x.fill(); // warning triangle
}
function drawChip(x, W, H) {
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#d9dce1'); g.addColorStop(0.5, '#b9bdc4'); g.addColorStop(1, '#cfd2d8');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = rng(11); x.strokeStyle = 'rgb(255 255 255/.18)'; for (let i = 0; i < 160; i++) { x.beginPath(); const y = r() * H; x.moveTo(0, y); x.lineTo(W, y + (r() - 0.5) * 3); x.stroke(); }
  x.fillStyle = '#2b2e35'; x.font = `700 ${H * 0.2}px system-ui, sans-serif`; x.fillText('ESP32-S3', W * 0.1, H * 0.4);
  x.font = `500 ${H * 0.12}px ui-monospace, Menlo, monospace`; x.fillText('FN8  2602', W * 0.1, H * 0.62); x.fillText('R2  QFN', W * 0.1, H * 0.78);
  x.beginPath(); x.arc(W * 0.9, H * 0.14, H * 0.05, 0, 7); x.fill();
}
function grainTex(aniso) {
  const t = canvasTex(128, 128, (x, w, h) => { const r = rng(5), d = x.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = 120 + r() * 100; d.data.set([v, v, v, 255], i); } x.putImageData(d, 0, 0); }, aniso, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.4, 0.4);
  return t;
}

function rr(w, h, r, holeW, holeH, holeR) {
  const mk = (W, H, R) => {
    const s = new THREE.Shape(), x = -W / 2, y = -H / 2;
    s.moveTo(x + R, y); s.lineTo(x + W - R, y); s.quadraticCurveTo(x + W, y, x + W, y + R);
    s.lineTo(x + W, y + H - R); s.quadraticCurveTo(x + W, y + H, x + W - R, y + H);
    s.lineTo(x + R, y + H); s.quadraticCurveTo(x, y + H, x, y + H - R);
    s.lineTo(x, y + R); s.quadraticCurveTo(x, y, x + R, y);
    return s;
  };
  const s = mk(w, h, r);
  if (holeW) s.holes.push(mk(holeW, holeH, holeR)); // Shape as hole works: Path subclass
  return s;
}
const extrude = (shape, depth, size = 0, thick = size) => new THREE.ExtrudeGeometry(shape, {
  depth, curveSegments: 10, bevelEnabled: size > 0, bevelThickness: thick, bevelSize: size, bevelSegments: 4,
});
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
const spring = () => ({ a: 0, v: 0 });
const step = (s, dt, w, z) => { s.v += (-w * w * s.a - 2 * z * w * s.v) * dt; s.a += s.v * dt; s.a = Math.max(-0.7, Math.min(0.7, s.a)); };
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

export function createModel(screenTexture, maxAniso = 4) {
  screenTexture.anisotropy = Math.min(maxAniso, 8);

  const bodyMat = new THREE.MeshPhysicalMaterial({ color: COLORWAYS.charcoal, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.22 });
  const bezelMat = bodyMat; // front follows the colorway so cream and coral read as cream and coral
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 1.6 });
  bodyMat.bumpMap = grainTex(maxAniso); bodyMat.bumpScale = 0.12;
  const pcbMat = new THREE.MeshStandardMaterial({ color: '#17503a', roughness: 0.5 });
  const boardTop = new THREE.MeshStandardMaterial({ map: canvasTex(1080, 520, (x, w, h) => drawBoard(x, w, h, false), maxAniso), bumpMap: canvasTex(1080, 520, (x, w, h) => drawBoard(x, w, h, true), maxAniso, false), bumpScale: 0.6, roughness: 0.45, metalness: 0.1 });
  const batTex = canvasTex(880, 440, drawBattery, maxAniso);
  const chipTex = canvasTex(256, 192, drawChip, maxAniso);
  const ambMat = new THREE.MeshStandardMaterial({ color: '#c98a2b', roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.6 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#b9bec6', metalness: 1, roughness: 0.28 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#c8322b', roughness: 0.5 });
  const blkMat = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.5 });
  const modMat = new THREE.MeshStandardMaterial({ color: '#08080a', roughness: 0.7 });
  const batMat = new THREE.MeshStandardMaterial({ color: '#3b3f4a', roughness: 0.6 });
  const labelMat = new THREE.MeshStandardMaterial({ color: '#cfd2d8', roughness: 0.8 });
  const chipMat = new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 0.9, roughness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d9b45a', metalness: 1, roughness: 0.3 });
  const metalMat = new THREE.MeshPhysicalMaterial({ color: '#d4d7dc', metalness: 1, roughness: 0.2, clearcoat: 0.3 });
  // Emissive screen: black base, texture as emissiveMap, untouched by tone mapping so Blip keeps its colours.
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x000000, roughness: 0.15, emissive: 0xffffff, emissiveMap: screenTexture, emissiveIntensity: 0, toneMapped: false,
  });

  // --- shell: back plate (chamfered), side wall ring, keyring lug. Parting lines come from the plate/bezel bevels.
  const shell = new THREE.Group();
  const plate = new THREE.Mesh(extrude(rr(65, 33, 5.5), 2.2, 0.5, 0.8), bodyMat);
  plate.position.z = -5.2;
  const wall = new THREE.Mesh(extrude(rr(66, 34, 6, 60, 28, 3), 4), bodyMat);
  wall.position.z = -2.2;
  const lugShape = rr(14, 10, 4);
  const hole = new THREE.Path(); hole.absarc(0, 1.5, 2.2, 0, Math.PI * 2, true);
  lugShape.holes.push(hole);
  const lug = new THREE.Mesh(extrude(lugShape, 4.2, 0.4), bodyMat);
  lug.position.set(0, 19, -3.1);
  shell.add(plate, wall, lug);
  // inner details: screw bosses, side ribs, USB-C opening, side button, mic holes
  const bossG = new THREE.CylinderGeometry(1.5, 1.8, 3.4, 18);
  for (const [bx, by] of SCREW_XY) { const b = new THREE.Mesh(bossG, bodyMat); b.rotation.x = Math.PI / 2; b.position.set(bx, by, -1.1); shell.add(b); }
  for (const sx of [-25, 25]) shell.add(box(1, 22, 1.1, bodyMat, sx, 0, -1.7));
  shell.add(box(10, 0.5, 3.8, blkMat, 0, -17.05, -0.4), box(7.4, 0.55, 1.4, steelMat, 0, -17.1, -0.4));
  const sideBtn = new THREE.Mesh(new RoundedBoxGeometry(1.8, 6.5, 2.6, 2, 0.6), bodyMat); sideBtn.position.set(33.4, 4, -0.4); shell.add(sideBtn);
  for (let i = 0; i < 4; i++) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 10), blkMat); h.position.set(-24 + i * 2, -17.1, -0.4); shell.add(h); }

  // --- battery: pouch with a label
  const battery = new THREE.Group();
  const batFront = new THREE.Mesh(new THREE.PlaneGeometry(43.4, 21.4), new THREE.MeshStandardMaterial({ map: batTex, roughness: 0.55 }));
  batFront.position.z = 1.32;
  battery.add(new THREE.Mesh(new RoundedBoxGeometry(44, 22, 2.6, 3, 1.2), batMat), batFront, box(2, 3.4, 1.4, whiteMat, 22.8, -4.4, 0.2));
  battery.position.z = -0.9;

  // --- pcb with a module and a few parts
  const pcb = new THREE.Group();
  const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(53.8, 25.8), boardTop); topPlane.position.z = 0.41;
  const can = new THREE.Mesh(new THREE.BoxGeometry(15, 12, 1.3), chipMat); can.position.set(-14, 1, 1);
  const canTop = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 11.6), new THREE.MeshStandardMaterial({ map: chipTex, metalness: 0.85, roughness: 0.38 })); canTop.position.set(-14, 1, 1.66);
  const usb = box(9, 3.4, 3.2, steelMat, 0, -12.4, 1.8);
  // surface-mount passives: one instanced draw for ~48 caps and resistors, kept clear of the big parts
  const smd = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.55, 0.4), modMat, 48), r = rng(21), dm = new THREE.Object3D();
  for (let i = 0, n = 0; n < 48 && i < 400; i++) {
    const x = r() * 50 - 25, y = r() * 22 - 11;
    if ((x > -22 && x < -6 && y > -5.5 && y < 7.5) || (x > 2.5 && x < 10 && y > 0.8 && y < 7.5) || Math.abs(x) < 5.5 && y < -9 || x > 20) continue;
    dm.position.set(x, y, 0.62); dm.rotation.z = r() < 0.5 ? 0 : Math.PI / 2; dm.scale.setScalar(0.8 + r() * 0.6); dm.updateMatrix(); smd.setMatrixAt(n++, dm.matrix);
  }
  const jst = box(4, 3.6, 1.3, whiteMat, 23.5, -5, -1.05), fpc = box(15, 1.8, 0.9, blkMat, 0, -10.6, 0.9);
  const tact = box(3.6, 3.6, 1.5, steelMat, 22, 9, 1.1), imu = box(3, 3, 0.9, modMat, 12, -3, 0.85);
  pcb.add(new THREE.Mesh(new RoundedBoxGeometry(54, 26, 0.8, 2, 0.3), pcbMat), topPlane, can, canTop, usb, smd, jst, fpc, tact, imu,
    box(6, 6, 0.9, modMat, 6.2, 4.2, 0.85), box(3, 2, 0.8, chipMat, 14, 3, 0.8), box(4, 2.5, 1.3, chipMat, 18, -8, 0.9), box(2, 1.2, 0.8, goldMat, 24, 4, 0.8));
  pcb.position.z = 0.8;

  // --- display module + emissive screen
  const screen = new THREE.Group();
  const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(54, 27), screenMat);
  screenPlane.position.z = 2.5;
  screen.add(box(56.6, 29, 0.5, steelMat, 0, 0, 1.0), box(55.4, 27.8, 1.2, modMat, 0, 0, 1.8), screenPlane);

  // --- front: black bezel with chamfered window + glass
  const glassG = new THREE.Group();
  const bezel = new THREE.Mesh(extrude(rr(64.4, 32.4, 5.2, 55.6, 28.6, 2.6), 2.6, 0.8), bezelMat);
  bezel.position.z = 2.6;
  const glass = new THREE.Mesh(new RoundedBoxGeometry(55.2, 28.2, 0.5, 2, 1.6), glassMat);
  glass.position.z = 5.2;
  glassG.add(bezel, glass);

  // --- keyring chain: lug > loop (yz plane) > ring (xy plane). Pendulum pivots at the lug hole.
  const loopPivot = new THREE.Group(); loopPivot.position.set(0, 20.5, -1);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(4, 0.85, 14, 40), metalMat);
  loop.rotation.y = Math.PI / 2; loop.position.y = 4;
  const ringPivot = new THREE.Group(); ringPivot.position.y = 6.6;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 1, 16, 56), metalMat);
  ring.position.y = 7;
  ringPivot.add(ring); loopPivot.add(loop, ringPivot);

  // screws that back out of the shell, a stretching display ribbon, battery wires and dashed assembly guides
  const screws = new THREE.Group();
  const screwG = new THREE.CylinderGeometry(0.9, 0.9, 6, 12).rotateX(Math.PI / 2).translate(0, 0, 3.45), headG = new THREE.CylinderGeometry(1.7, 1.7, 0.9, 20).rotateX(Math.PI / 2);
  for (const [sx, sy] of SCREW_XY) {
    const sc = new THREE.Group(); sc.position.set(sx, sy, 0);
    sc.add(new THREE.Mesh(screwG, steelMat), new THREE.Mesh(headG, steelMat), box(2.6, 0.45, 0.3, blkMat, 0, 0, -0.5), box(0.45, 2.6, 0.3, blkMat, 0, 0, -0.5));
    screws.add(sc);
  }
  const ribbon = box(14, 0.16, 1, ambMat);
  const wires = [new THREE.Mesh(new THREE.BufferGeometry(), redMat), new THREE.Mesh(new THREE.BufferGeometry(), blkMat)];
  const guideGeo = new THREE.BufferGeometry().setFromPoints([[0, 0], ...SCREW_XY].flatMap(([gx, gy]) => [new THREE.Vector3(gx, gy, -78), new THREE.Vector3(gx, gy, 66)]));
  const guides = new THREE.LineSegments(guideGeo, new THREE.LineDashedMaterial({ color: '#8c93a0', dashSize: 2.2, gapSize: 2.2, transparent: true, opacity: 0, depthWrite: false }));
  guides.computeLineDistances();

  const inner = new THREE.Group();
  inner.scale.setScalar(MM);
  inner.add(glassG, screen, pcb, battery, shell, loopPivot, screws, ribbon, ...wires, guides);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(66, 34, 12), new THREE.MeshBasicMaterial({ visible: false }));
  inner.add(hit);
  const wobble = new THREE.Group(); wobble.add(inner);
  const root = new THREE.Group(); root.add(wobble);

  const parts = { glass: glassG, screen, pcb, battery, shell };
  const partOrder = Object.keys(parts);

  // pendulum: a/b = loop swing (z / x axes), a2/b2 = ring relative to loop
  const p = { a: spring(), b: spring(), a2: spring(), b2: spring() };
  const wob = { shake: 0, notify: 0, pet: 0 };
  const tgt = new THREE.Color();
  const v3 = new THREE.Vector3();
  let boot = 0, wireSig = 1e9;
  const v3a = new THREE.Vector3(), v3b = new THREE.Vector3();

  const model = {
    root, hit, parts, screenMat, bodyMat,
    setColor(hex, k) { bodyMat.color.lerp(tgt.set(hex), k); },
    // add angular velocity to the keyring swing (rad/s), from scroll or drag
    swing(vz, vx = 0) { if (REDUCED) return; p.a.v += vz; p.b.v += vx; },
    kick(kind) {
      if (REDUCED) return;
      if (kind === 'shake') { wob.shake = 1; p.a.v += (Math.random() < 0.5 ? -1 : 1) * 7; p.b.v += (Math.random() - 0.5) * 6; }
      else if (kind === 'notify') { wob.notify = 1; p.a.v += 2.5; }
      else if (kind === 'pet') { wob.pet = 1; p.a.v += 1.5; }
    },
    // intro: seconds since assembly began, or -1 when done/skipped. e: damped explode 0..1.
    update(dt, { e, intro, t }) {
      for (const k of partOrder) {
        const g = parts[k];
        const [ix, iy, iz, ir, delay] = INTRO[k];
        const u = intro < 0 ? 1 : ease((intro - delay) / 0.65);
        g.position.set(ix * (1 - u), iy * (1 - u), iz * (1 - u) + EXPLODE[k] * e);
        g.rotation.z = ir * (1 - u);
      }
      // depth: parts drift gently apart in z and wobble while exploded; screws spin out of the back, guides fade in
      let i = 0;
      for (const k of partOrder) { const g = parts[k]; g.position.y += Math.sin(t * 0.9 + i * 1.7) * 0.8 * e; g.rotation.y = Math.sin(t * 0.5 + i) * 0.025 * e; i++; }
      screws.visible = guides.visible = e > 0.02;
      screws.position.z = -6.45 + (EXPLODE.shell - 24) * e; screws.rotation.z = e * 5;
      guides.material.opacity = 0.4 * e;
      const sig = parts.screen.position.z + parts.pcb.position.z * 3 + parts.battery.position.z * 7;
      if (Math.abs(sig - wireSig) > 0.02) {
        wireSig = sig;
        const bz = parts.battery.position.z, pz = parts.pcb.position.z, sz = parts.screen.position.z;
        ribbon.position.set(0, -13.5, (sz + 1.8 + pz + 0.9) / 2); ribbon.scale.z = Math.max(0.4, Math.abs(sz + 1.8 - (pz + 0.9)));
        [[-3.6, -3.4, 0], [-4.9, -4.8, 1]].forEach(([by, py, n]) => {
          const p0 = v3a.set(22.8, by, bz + 0.2), p1 = v3b.set(23.5, py, pz - 1.05);
          const c = new THREE.CatmullRomCurve3([p0.clone(), new THREE.Vector3(26.5, by, bz + (pz - bz) * 0.3), new THREE.Vector3(26.5, py - 1.2, bz + (pz - bz) * 0.7), p1.clone()]);
          wires[n].geometry.dispose(); wires[n].geometry = new THREE.TubeGeometry(c, 16, 0.36, 6, false);
        });
      }
      loopPivot.scale.setScalar(intro < 0 ? 1 : ease((intro - 0.5) / 0.5));
      // screen boots after the parts land
      boot += ((intro < 0 || intro > 0.85 ? 1 : 0) - boot) * (1 - Math.exp(-dt * 6));
      screenMat.emissiveIntensity = boot;

      if (REDUCED) return;
      const w1 = 9, w2 = 13;
      step(p.a, dt, w1, 0.16); step(p.b, dt, w1 * 0.9, 0.2);
      p.a2.v += -p.a.v * 0.5 * dt * 10; p.b2.v += -p.b.v * 0.4 * dt * 10;
      step(p.a2, dt, w2, 0.14); step(p.b2, dt, w2, 0.18);
      loopPivot.rotation.set(p.b.a, 0, p.a.a);
      ringPivot.rotation.set(p.b2.a, 0, p.a2.a);

      wob.shake = Math.max(0, wob.shake - dt / 1.5);
      wob.notify = Math.max(0, wob.notify - dt / 0.7);
      wob.pet = Math.max(0, wob.pet - dt / 0.55);
      const s = wob.shake, n = wob.notify, pt = wob.pet;
      wobble.rotation.z = Math.sin(t * 38) * 0.05 * s + Math.sin(t * 23) * 0.03 * s + Math.sin(t * 64) * 0.02 * n;
      wobble.rotation.x = Math.sin(t * 29) * 0.03 * s;
      wobble.position.x = Math.sin(t * 31) * 0.012 * s + Math.sin(t * 70) * 0.004 * n;
      wobble.position.y = Math.abs(Math.sin(t * 14)) * 0.025 * pt * pt;
      wobble.scale.setScalar(1 + Math.sin(t * 22) * 0.025 * pt);
    },
    // project a part's anchor to viewport px. Call after root transform is set.
    project(name, camera, out, w = innerWidth, h = innerHeight) {
      const [x, y, z] = ANCHOR[name];
      parts[name].updateWorldMatrix(true, false);
      v3.set(x, y, z).applyMatrix4(parts[name].matrixWorld).project(camera);
      out.x = (v3.x * 0.5 + 0.5) * w; out.y = (-v3.y * 0.5 + 0.5) * h;
    },
  };
  return model;
}
