// A ring of small Blip-screen tiles orbiting the device: ONE instanced draw call, all motion in the vertex shader.
// Scroll/pointer speed (uVel) tumbles the tiles and splits their RGB channels; both resolve to sharp as it settles.
import * as THREE from 'three';

const N = 16;
const PAL = ['#FFC83D', '#2ED8A3', '#4CC2FF', '#FF7BB5']; // yellow, mint, sky, pink; index.js overwrites from the css tokens
const VERT = /* glsl */ `
attribute vec4 aSeed; // x phase, y height band, z speed variation, w tumble sign/random
uniform float uSpin, uVel;
uniform vec3 uPal[4];
varying vec2 vP;
varying vec3 vC;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
void main(){
  vP = position.xy;
  vC = uPal[int(floor(aSeed.z * 3.99))]; // pop colour per tile frame
  float ang = aSeed.x * 6.2831 + uSpin * (0.75 + aSeed.z * 0.5);
  vec3 c = vec3(sin(ang) * 0.58, aSeed.y, cos(ang) * 0.95);
  vec3 l = vec3(position.xy * 0.2, 0.0);
  float tum = uVel * (aSeed.w * 2.0 - 1.0) * 3.2;
  l.yz = rot(tum) * l.yz;           // tumble end over end while fast
  l.xy = rot(tum * 0.4) * l.xy;
  l.xz = rot(-ang) * l.xz;          // face outward like a cylinder of cards
  gl_Position = projectionMatrix * modelViewMatrix * vec4(c + l, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uVel, uShow;
varying vec2 vP;
varying vec3 vC;
float sdRound(vec2 p){ vec2 q = abs(p) - vec2(0.5, 0.25) + 0.06; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.06; }
vec4 tile(vec2 p){
  float cov = 1.0 - smoothstep(-0.004, 0.004, sdRound(p));
  vec2 uv = vec2(p.x / 0.9 + 0.5, p.y / 0.4 + 0.5);
  float inside = step(abs(p.x), 0.45) * step(abs(p.y), 0.2);
  vec3 col = mix(vC, texture2D(uTex, uv).rgb, inside);
  return vec4(col, cov);
}
void main(){
  vec2 off = vec2(0.07, 0.02) * uVel;
  vec4 r = tile(vP + off), g = tile(vP), b = tile(vP - off);
  vec3 cov = vec3(r.a, g.a, b.a);
  float a = max(cov.r, max(cov.g, cov.b));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(r.r, g.g, b.b) * cov * uShow, a * uShow);
  #include <colorspace_fragment>
}`;

export function createTiles(texture) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1.4, 0.7));
  const seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const up = i % 2 === 0; // two bands, above and below the device so the product stays clear
    seed.set([(i + Math.random() * 0.4) / N, (up ? 1 : -1) * (up ? 0.45 + Math.random() * 0.25 : 0.4 + Math.random() * 0.3), Math.random(), Math.random()], i * 4);
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide,
    uniforms: { uTex: { value: texture }, uPal: { value: PAL.map((c) => new THREE.Color(c)) }, uSpin: { value: 0 }, uVel: { value: 1 }, uShow: { value: 0 } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const u = mat.uniforms;
  // colours: array of 4 css colour strings (any THREE.Color input)
  const setPalette = (cols) => cols.forEach((c, i) => u.uPal.value[i].set(c));
  return { mesh, uniforms: u, setPalette };
}
