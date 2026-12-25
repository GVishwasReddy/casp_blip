// The CLASP Dot model, made in Blender by tools/device/build.py (public/models/clasp.glb). Same interface as createModel in
// model.js, which stays as the fallback. Hierarchy: root (rig pose) > wobble > inner (metres scaled so the body is 1 wide) > parts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORWAYS, MM, ease, jiggle, spring, step } from './model.js';
import { diffuse, glassMaterial } from './studio.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WAIT = 4000; // ms to wait for the file before the built-in device is used
const NEEDED = ['body', 'lug', 'bezel', 'glass', 'screen', 'button', 'port', 'link', 'ring'];

// resolves to the parts by name
export async function loadDevice(buffer) {
  if (!buffer) throw new Error('no model file');
  const data = await Promise.race([buffer, new Promise((_, no) => { setTimeout(no, WAIT, new Error('timed out')); })]);
  const gltf = await new GLTFLoader().parseAsync(data, '');
  const parts = {};
  gltf.scene.traverse((o) => { if (o.isMesh) parts[o.name] = o; });
  for (const k of NEEDED) if (!parts[k]) throw new Error(`model has no part "${k}"`);
  return { group: gltf.scene, parts };
}

// Lay the baked finish map (red, green: slope; blue: gloss) on a material from three sides, so parts need no texture coordinates.
// unit: model position -> mm-like units (body = 66). grain: how strongly the slope tilts the surface. gloss: roughness variation.
// place: where the device is on the page, so the studio can be worked out around it. mirror: metal also shows the body it hangs from.
function finish(mat, map, place, { unit, tile, grain, gloss, patch, mirror = false, cheap }) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, place, { finishMap: { value: map } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp; varying vec3 vFn; varying vec3 vSp; uniform vec4 place;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFp = position * ${unit.toFixed(4)}; vFn = normal; vSp = ((modelMatrix * vec4(position, 1.)).xyz - place.xyz) / place.w;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vFp; varying vec3 vFn; varying vec3 vSp; uniform sampler2D finishMap; uniform mat3 normalMatrix, turn; uniform vec3 paint; uniform float level;
        ${diffuse(cheap)}
        vec3 fw(){ vec3 w = pow(abs(normalize(vFn)), vec3(4.)); return w / (w.x + w.y + w.z); }
        // the body as a flat ellipsoid, seen from p along d (both in the device's own axes): its colour, and how much of it is in the way
        vec4 seeBody(vec3 p, vec3 d){
          vec3 r = vec3(.5, .5, .1), a = p / r, b = d / r; float h = max(-dot(a, b) / dot(b, b), 0.); vec3 m = a + b * h;
          vec3 at = p + d * h, n = normalize(at / (r * r) + 1e-5);
          return vec4(paint * studioLight(at * turn, n * turn) * RECIPROCAL_PI + .01, smoothstep(1.15, .85, dot(m, m)) * step(1e-4, h));
        }`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment
        .replace('textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 )', 'vec4( vec3( studioLight( vSp, worldNormal ) * RECIPROCAL_PI ), 1. )')
        // seen edge-on, a rough surface mirrors more sharply: this keeps the thin bright rims of real plastic
        .replace('roughness * roughness) );', 'roughness * roughness * ( 1.0 - edgeOn ) ) );').replace('vec3 reflectVec = reflect(', 'float edgeOn = pow( 1.0 - saturate( dot( viewDir, normal ) ), 2.0 ); vec3 reflectVec = reflect(')
        .replace('textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `textureCubeUV( envMap, onShell( vSp, reflectVec ), roughness * ( 1.0 - 0.45 * edgeOn ) );
          ${mirror ? 'vec4 seen = seeBody( turn * vSp, turn * reflectVec ); envMapColor.rgb = mix( envMapColor.rgb, seen.rgb, seen.a );' : ''}`))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { vec3 w = fw(), p = vFp / ${patch.toFixed(2)};
          float g = texture2D(finishMap, p.yz).b * w.x + texture2D(finishMap, p.xz).b * w.y + texture2D(finishMap, p.xy).b * w.z;
          #ifdef USE_NORMALMAP
            g = texture2D(normalMap, vNormalMapUv).b; // drawn along the wire
          #endif
          roughnessFactor = clamp(roughnessFactor + (g - .5) * ${gloss.toFixed(3)}, .02, 1.); }`)
      .replace('#include <normal_fragment_maps>', `${THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale; mapN.z = 1.;')} // blue holds gloss, not height
        ${grain ? `{ vec3 w = fw(), p = vFp / ${tile.toFixed(2)};
          vec2 a = texture2D(finishMap, p.yz, -.6).rg - .5, b = texture2D(finishMap, p.xz, -.6).rg - .5, c = texture2D(finishMap, p.xy, -.6).rg - .5;
          vec3 t = vec3(0., a) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c, 0.) * w.z;
          normal = normalize(normal + normalMatrix * t * ${grain.toFixed(3)} * length(vFn) / max(length(normalMatrix * vFn), 1e-6)); }` : ''}`)
      // baked shading in the gaps also dims reflections, which would otherwise glow inside them
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        #ifdef USE_COLOR_ALPHA
          reflectedLight.indirectSpecular *= vColor.r;
        #endif
        ${mirror ? 'reflectedLight.indirectSpecular *= mix(.45, 1., smoothstep(.7, 2.8, length(vFp))); // where link, ring and lug touch' : `{ // light hardly reaches the seam and the joint around the glass
          float open_ = 1.;
          #ifndef USE_AOMAP
          float r = length(vFp.xy), w = .3 + 1.2 * fwidth(vFp.z); open_ -= min(.93, .4 / w) * smoothstep(w, .05, abs(vFp.z - 2.22)) * smoothstep(31.9, 32.8, r) * step(r, 33.2);
          open_ *= mix(.05, 1., smoothstep(29.3, 29.95, r + max(0., 5. - vFp.z) * 4. + step(vFp.z, 3.) * 9.));
          #endif
          // the metal link through the lug takes some light from the plastic next to it
          open_ *= 1. - .6 * exp(-max(0., length(vec2(length(vFp.yz - vec2(41.65, -1.2)) - 3.7, vFp.x)) - .85) / .8);
          reflectedLight.indirectSpecular *= open_; reflectedLight.indirectDiffuse *= open_;
        }`}`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= level;\n#include <opaque_fragment>')
      // a trace of film grain, which also keeps the long soft gradients free of steps
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .008;`);
  };
  mat.customProgramCacheKey = () => `finish${unit}${tile}${grain}${gloss}${patch}${mirror}${cheap}`;
  return mat;
}

// The page swatch as real paint: white plastic sends back about four fifths of the light, black about a thirtieth
const swatch = new THREE.Color(), WHITE = new THREE.Color(0.78, 0.775, 0.76), BLACK = new THREE.Color(0.034, 0.034, 0.035);
const paint = (hex) => (swatch.set(hex).r > 0.4 ? WHITE : BLACK);

export function createDevice(screenTexture, maxAniso, { group, parts, cheap = false }) {
  screenTexture.anisotropy = Math.min(maxAniso, 8);
  const q = parts.body.parent.scale.x, unit = q / (0.048 * MM); // the file stores positions as fractions of its largest one
  const map = parts.body.material.normalMap; map.anisotropy = Math.min(maxAniso, 8);

  // position + size of the device, its turn (page axes -> its own), paint colour, and the light level of the page theme
  const place = { place: { value: new THREE.Vector4(0, 0, 0, 1) }, turn: { value: new THREE.Matrix3() }, paint: { value: null }, level: { value: 1 } };
  const shade = parts.body.material.aoMap || null, steel = parts.ring.material.normalMap || null;
  for (const m of [shade, steel]) if (m) m.anisotropy = map.anisotropy;
  const plastic = (o) => finish(new THREE.MeshPhysicalMaterial({ roughness: 0.43, aoMap: shade, ...o }), map, place, { unit, tile: 16, grain: 0.4, gloss: 0.09, patch: 61, cheap });
  const bodyMat = plastic({ vertexColors: !shade }), bezelMat = plastic({ roughness: 0.41 });
  bodyMat.color.copy(paint(COLORWAYS.charcoal)); bezelMat.color = place.paint.value = bodyMat.color; // one colour object, so all follow the colorway
  const metalMat = finish(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.56, 0.53, 0.49), metalness: 1, roughness: 0.17, normalMap: steel, normalScale: new THREE.Vector2(0.55, 0.55) }), map, place, { unit, tile: 7, grain: steel ? 0 : 0.02, gloss: steel ? 0.3 : 0.06, patch: 23, mirror: true, cheap });
  const portMat = finish(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.35, 0.34, 0.33), metalness: 1, roughness: 0.3, vertexColors: true }), map, place, { unit, tile: 7, grain: 0, gloss: 0.1, patch: 23, mirror: true, cheap });
  const darkMat = new THREE.MeshBasicMaterial({ color: '#030303' }); // gaps and holes
  const inkMat = new THREE.MeshBasicMaterial({ color: '#010101' }); // printed border under the glass
  const glassMat = glassMaterial(place, parts.glass.material.roughnessMap || null);
  // Unlit screen, untouched by lights and tone mapping, so Dot's colours match the 2D canvas. The colour is its brightness.
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: screenTexture, toneMapped: false });

  const mats = { body: bodyMat, dark: darkMat, glass: glassMat, screen: screenMat, metal: metalMat };
  for (const [name, mesh] of Object.entries(parts)) {
    mesh.material = name === 'bezel' ? bezelMat : name === 'port' ? portMat : name === 'border' ? inkMat : mats[mesh.material.name] || darkMat;
  }

  // the ring hangs in the link, the link hangs in the lug: each one turns about its own origin
  const link = parts.link, ring = parts.ring;
  ring.position.sub(link.position); link.add(ring);
  group.scale.setScalar(1 / 0.048);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 12 * MM, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
  const wobble = new THREE.Group(); wobble.add(group, hit);
  const root = new THREE.Group(); root.add(wobble);

  const p = { a: spring(), b: spring(), a2: spring(), b2: spring() }; // link swing (z, x), ring relative to the link
  const wob = { shake: 0, notify: 0, pet: 0 };
  let boot = 0;
  return {
    root, hit, parts, screenMat, bodyMat,
    setColor(hex, k) { bodyMat.color.lerp(paint(hex), k); },
    // where the device is this frame and how strong the studio light is; call after root is placed
    light(level) {
      wobble.updateWorldMatrix(true, false); const m = wobble.matrixWorld;
      const v = place.place.value, s = m.getMaxScaleOnAxis(); v.set(m.elements[12], m.elements[13], m.elements[14], s);
      place.turn.value.setFromMatrix4(m).multiplyScalar(1 / s).transpose(); place.level.value = level;
    },
    // add angular velocity to the ring (rad/s), from scroll or drag
    swing(vz, vx = 0) { if (REDUCED) return; p.a.v += vz; p.b.v += vx; },
    kick(kind) {
      if (REDUCED) return;
      if (kind === 'shake') { wob.shake = 1; p.a.v += (Math.random() < 0.5 ? -1 : 1) * 7; p.b.v += (Math.random() - 0.5) * 6; }
      else if (kind === 'notify') { wob.notify = 1; p.a.v += 2.5; }
      else if (kind === 'pet') { wob.pet = 1; p.a.v += 1.5; }
    },
    // intro: seconds since it began, or -1 when done. The ring drops in and the screen comes on; the body is always whole.
    update(dt, { intro, t }) {
      link.scale.setScalar(intro < 0 ? 1 : Math.max(1e-3, ease((intro - 0.5) / 0.5)));
      boot += ((intro < 0 || intro > 0.85 ? 1 : 0) - boot) * (1 - Math.exp(-dt * 6));
      screenMat.color.setScalar(boot);
      if (REDUCED) return;
      step(p.a, dt, 9, 0.16); step(p.b, dt, 8.1, 0.2);
      p.a2.v -= p.a.v * 5 * dt; p.b2.v -= p.b.v * 4 * dt;
      step(p.a2, dt, 13, 0.14); step(p.b2, dt, 13, 0.18);
      link.rotation.set(p.b.a, 0, p.a.a);
      ring.rotation.set(p.b2.a, 0, p.a2.a);
      jiggle(wobble, wob, dt, t);
    },
  };
}
