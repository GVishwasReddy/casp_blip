// Photo studio around the device: a few large soft boxes and strips in a dark room. They stand close, as in a real product shot, so
// light and reflections change across flat faces too. The room keeps still while the device turns.
//   diffuse light : worked out per pixel from the distance and size of each light
//   reflections   : one blurred picture of the room (PMREM), looked up as if the lights stood SHELL away
//   glass         : each light is traced directly, so its soft edges stay clean
// Unit: body widths, origin at the device centre, x right, y up, z towards the viewer.
import * as THREE from 'three';

// soft: how much of the half width fades out at the edge. glass: strength in the glass, so the picture under it stays readable.
// cut: how many pieces (top to bottom) the light is split into when working out diffuse light
export const LIGHTS = [
  { name: 'top', pos: [-0.1, 2.5, 0.7], size: [3.2, 2.0], power: 5, soft: 0.5, glass: 0.25, cut: 4 },
  { name: 'window', pos: [-2.4, 0.8, 1.7], size: [1.1, 3.0], power: 6, soft: 0.6, glass: 0.75, cut: 2 },
  { name: 'front', pos: [-1.1, 1.9, 2.5], size: [1.7, 0.8], power: 3, soft: 0.9, glass: 0.25 },
  { name: 'strip', pos: [2.35, 0.4, 0.3], size: [0.42, 3.0], power: 9, soft: 0.8, glass: 1 },
  { name: 'backL', pos: [-2.0, 0.4, -2.0], size: [0.8, 2.8], power: 9, soft: 0.7, glass: 0.3 },
  { name: 'backR', pos: [2.1, 0.4, -1.9], size: [0.7, 2.8], power: 10, soft: 0.7, glass: 0.3 },
  { name: 'floor', pos: [0.2, -2.2, 1.0], size: [3.6, 2.6], power: 1.3, soft: 0.9, glass: 1 },
];
export const ROOM = 0.04; // light from the dark walls
const SHELL = 2.6;

const f = (v) => v.toFixed(5), v3 = (v) => `vec3(${[v.x, v.y, v.z].map(f)})`;
const RECTS = LIGHTS.map(({ pos, size: [w, h], power, soft, glass, cut = 1 }) => {
  const p = new THREE.Vector3(...pos), n = p.clone().normalize().negate();
  const x = new THREE.Vector3(...(Math.abs(n.y) < 0.9 ? [0, 1, 0] : [0, 0, -1])).cross(n).normalize(), y = n.clone().cross(x);
  const area = w * h * 0.82 * (1 - soft / 2) ** 2; // what is left of it after the soft edges
  const discs = Array.from({ length: cut }, (_, i) => p.clone().addScaledVector(y, ((i + 0.5) / cut - 0.5) * h * (1 - soft / 2)));
  return { p, n, x: x.divideScalar(w / 2), y: y.divideScalar(h / 2), area, discs, power, soft, glass };
});

const TRACE = `
  float boxLight(vec3 o, vec3 d, vec3 p, vec3 n, vec3 x, vec3 y, float soft){
    float k = dot(d, n), t = dot(p - o, n) / min(k, -1e-4);
    vec3 h = o + d * t - p; vec2 q = vec2(dot(h, x), dot(h, y)), e = smoothstep(0., soft, 1. - abs(q));
    return step(k, -1e-4) * step(0., t) * e.x * e.y * (.6 + .4 * exp(-1.5 * dot(q, q)));
  }
  float traceRoom(vec3 o, vec3 d, bool glass){
    float v = ${f(ROOM)};
    ${RECTS.map((r) => `v += ${f(r.power)} * (glass ? ${f(r.glass)} : 1.) * boxLight(o, d, ${v3(r.p)}, ${v3(r.n)}, ${v3(r.x)}, ${v3(r.y)}, ${f(r.soft)});`).join('\n    ')}
    return v;
  }`;
// light arriving at point p on a surface facing n, each light taken as a disc of the same size
// cheap: each light as a single disc
export const diffuse = (cheap) => `
  float discLight(vec3 p, vec3 n, vec3 c, vec3 face, float area){
    vec3 l = c - p; float d2 = dot(l, l), s2 = area / (area + PI * d2), s = sqrt(s2), k = dot(n, l) / sqrt(d2);
    float lit = k > s ? k : k < -s ? 0. : (k + s) * (k + s) / (4. * s);
    return PI * s2 * lit * max(0., -dot(face, l) / sqrt(d2));
  }
  float studioLight(vec3 p, vec3 n){
    float v = PI * ${f(ROOM)};
    ${RECTS.flatMap((r) => (cheap ? [r.p] : r.discs).map((c, _, all) => `v += ${f(r.power)} * discLight(p, n, ${v3(c)}, ${v3(r.n)}, ${f(r.area / all.length)});`)).join('\n    ')}
    return v;
  }
  vec3 onShell(vec3 p, vec3 d){ float b = dot(p, d); return normalize(p + d * (sqrt(max(0., b * b - dot(p, p) + ${f(SHELL * SHELL)})) - b)); }`;

export function studio() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; ${TRACE}\nvoid main(){ gl_FragColor = vec4(vec3(traceRoom(vec3(0.), normalize(d), false)), 1.); }`,
  });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat));
  return s;
}

// Glass over the screen. Reflections are laid over the picture as light on top of light (screen blend), never washing its colours out.
// smudge: faint wiping marks (green, 1 = clean) that only show inside a reflection.
export function glassMaterial(place, smudge) {
  return new THREE.ShaderMaterial({
    uniforms: { ...place, smudge: { value: smudge } }, defines: smudge ? { SMUDGE: 1 } : {}, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    vertexShader: `uniform vec4 place; varying vec3 vP; varying vec3 vN; varying vec3 vE; varying vec2 vS;
      void main(){
        vS = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = (w.xyz - place.xyz) / place.w; vE = (cameraPosition - place.xyz) / place.w;
        vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float level; varying vec3 vP; varying vec3 vN; varying vec3 vE; varying vec2 vS; uniform sampler2D smudge;
      #define PI 3.14159265
      ${TRACE} ${diffuse(true)}
      void main(){
        vec3 n = normalize(vN), e = normalize(vE - vP); float k = clamp(dot(n, e), 0., 1.);
        float fresnel = .021 + .979 * pow(1. - k, 5.); // coated: half of what bare glass sends back
        vec3 r = reflect(-e, n); float turnRate = smoothstep(.01, .12, length(fwidth(n))); // the rolled edge is thinner than a pixel: blur it
        float v = mix(traceRoom(vP, r, true) * fresnel, studioLight(vP, normalize(r + n)) * min(fresnel, .12) * .35, turnRate);
        #ifdef SMUDGE
          float worn = 1. - texture2D(smudge, vS).g; v = v * (1. - .35 * worn) + worn * .001 * studioLight(vP, normalize(r + n));
        #endif
        v += .0014 * studioLight(vP, r); // faint sheen of the black layer below
        v *= level;
        gl_FragColor = vec4(vec3(v), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
