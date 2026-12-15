/* Figura 3D de los ejercicios (06/12/2026).
   Un solo visor WebGL compartido: se coloca dentro de la figura que se está animando (ficha o bloque).
   Recibe los puntos que calcula build() del motor del libro (vista de perfil, piso en y=180)
   y los lleva a 3D separando los lados izquierdo y derecho en profundidad. */
import * as THREE from "./lib/three.module.min.js";
import { OrbitControls } from "./lib/OrbitControls.js";

const CX = 100, HIPW = 9, SHW = 15;
/* Ejercicios que el libro dibuja en el plano frontal: el ancho del dibujo es el ancho del cuerpo */
const FRONTAL = new Set(["Sentadilla lateral", "Abducción de costado"]);
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

let HOT, HOT2, renderer, scene, cam, ctr, fig, propG, S, host = null, curName = null, front = false, lastProps = null, camAuto = false;
const up = new THREE.Vector3(0, 1, 0);

function P(q, z) {
  return front ? new THREE.Vector3(z * 0.25, 180 - q[1], q[0] - CX) : new THREE.Vector3(q[0] - CX, 180 - q[1], z);
}

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.domElement.className = "fig3d-canvas";
  renderer.domElement.setAttribute("aria-hidden", "true");
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(38, 1, 1, 2000);
  ctr = new OrbitControls(cam, renderer.domElement);
  Object.assign(ctr, { enableDamping: true, autoRotate: !REDUCED, autoRotateSpeed: 2.2, enablePan: false,
    minDistance: 170, maxDistance: 520, maxPolarAngle: Math.PI * 0.49 });

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x20262e, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(120, 260, 160); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200 });
  sun.shadow.mapSize.set(1024, 1024); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(170, 64), new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(167, 170, 64), new THREE.MeshBasicMaterial({ color: 0xFF8A3D }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; scene.add(ring);

  const M = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const near = M(0xE9D3B0, .55), far = M(0xC9B08A, .6), torso = M(0xD8C4A6, .55), joint = M(0x2B3440, .4);
  /* músculo que trabaja: rojo que late (como los mapas musculares de los reels) */
  HOT = new THREE.MeshStandardMaterial({ color: 0xE0342C, roughness: .45, emissive: 0xFF2A1A, emissiveIntensity: .4 });
  HOT2 = new THREE.MeshStandardMaterial({ color: 0xB8261F, roughness: .5, emissive: 0xFF2A1A, emissiveIntensity: .3 });
  fig = new THREE.Group(); scene.add(fig);
  propG = new THREE.Group(); scene.add(propG);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 16), sph = new THREE.SphereGeometry(1, 20, 14);
  const seg = (r, m) => { const o = new THREE.Mesh(cyl, m); o.castShadow = true; o.userData.r = r; o.userData.m0 = m; fig.add(o); return o; };
  const ball = (r, m) => { const o = new THREE.Mesh(sph, m); o.scale.setScalar(r); o.castShadow = true; o.userData.m0 = m; fig.add(o); return o; };
  S = {
    thigh1: seg(5.5, near), shin1: seg(4.5, near), foot1: seg(3, near),
    thigh2: seg(5.5, far), shin2: seg(4.5, far), foot2: seg(3, far),
    ua1: seg(4, near), fa1: seg(3.4, near), ua2: seg(4, far), fa2: seg(3.4, far),
    torso: seg(10, torso), pelvis: seg(6.5, torso), shoulders: seg(5, torso), neck: seg(3.5, near),
    head: ball(9.5, near), j: [...Array(12)].map(() => ball(4.2, joint)),
    cyl, mats: { prop: M(0x6B7785, .8), acc: M(0x5BD08A, .5) }
  };
}

/* grupo muscular → piezas del maniquí (1 = lado cercano, 2 = lejano) */
const GRUPOS = {
  piernas: ["thigh1", "thigh2"], gluteos: ["pelvis", "j0", "j1"], pantorrillas: ["shin1", "shin2"],
  abdomen: ["torso"], pecho: ["torso", "shoulders"], espalda: ["torso", "shoulders"],
  hombros: ["shoulders", "j6", "j7"], brazos: ["ua1", "ua2"], agarre: ["fa1", "fa2"]
};
function muscles(list) {
  const on = new Set();
  (list || []).forEach(g => (GRUPOS[g] || []).forEach(k => on.add(k)));
  const piece = k => k[0] === "j" ? S.j[+k.slice(1)] : S[k];
  ["thigh1","thigh2","shin1","shin2","ua1","ua2","fa1","fa2","torso","pelvis","shoulders"].forEach(k => S[k].material = S[k].userData.m0);
  S.j.forEach(b => b.material = b.userData.m0);
  on.forEach(k => { const o = piece(k); if (o) o.material = /2$|j1|j7/.test(k) ? HOT2 : HOT; });
}

function place(m, a, b) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length() || 0.01;
  m.position.copy(a).addScaledVector(d, .5); m.scale.set(m.userData.r, L, m.userData.r);
  m.quaternion.setFromUnitVectors(up, d.normalize());
}

function buildProps(list) {
  for (const c of [...propG.children]) { c.geometry !== S.cyl && c.geometry.dispose(); }
  propG.clear();
  const { prop, acc } = S.mats, X = v => v - CX, Y = v => 180 - v;
  const box = (w, h, d, x, y, z, m = prop) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; propG.add(o); return o; };
  const rod = (a, b, r, m = prop) => { const o = new THREE.Mesh(S.cyl, m); o.userData.r = r; place(o, a, b); o.castShadow = true; propG.add(o); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  (list || []).forEach(o => {
    switch (o.t) {
      case "chair": box(o.w, 5, 40, X(o.x + o.w / 2), Y(o.y) - 2.5, 0);
        [[4, 16], [o.w - 4, 16], [4, -16], [o.w - 4, -16]].forEach(([dx, z]) => box(3, 180 - o.y, 3, X(o.x + dx), (180 - o.y) / 2, z));
        box(3, 48, 40, X(o.x + 3), Y(o.y) + 24, 0); break;
      case "sofa": box(o.w, 180 - o.y, 90, X(o.x + o.w / 2), (180 - o.y) / 2, 0); break;
      case "step": box(o.w, 180 - o.y, 60, X(o.x + o.w / 2), (180 - o.y) / 2, 0); break;
      case "wall": box(8, 200, 160, o.side === "r" ? X(o.x) + 4 : X(o.x) - 4, 100, 0); break;
      case "bar": rod(V(X(o.x), Y(o.y), -40), V(X(o.x), Y(o.y), 40), 2.5, acc);
        rod(V(X(o.wall), Y(o.y), -40), V(X(o.x), Y(o.y), -40), 2.5); rod(V(X(o.wall), Y(o.y), 40), V(X(o.x), Y(o.y), 40), 2.5); break;
      case "dip": [-22, 22].forEach(z => { rod(V(X(o.x - 30), Y(o.y), z), V(X(o.x), Y(o.y), z), 3, acc); rod(V(X(o.x - 15), 0, z), V(X(o.x - 15), Y(o.y), z), 2.5); }); break;
      case "handle": [-14, 14].forEach(z => rod(V(X(o.x), Y(o.y) - 9, z), V(X(o.x), Y(o.y) + 9, z), 3, acc)); rod(V(X(o.wall), Y(o.y), 0), V(X(o.x), Y(o.y), 0), 2.5); break;
      case "captain": box(10, 92, 40, X(o.wall + 8), 78, 0); [-18, 18].forEach(z => box(o.x - o.wall, 6, 8, X((o.x + o.wall) / 2), Y(o.y), z)); break;
      case "wheel": { const m = new THREE.Mesh(new THREE.TorusGeometry(8, 3, 12, 24), acc); m.userData.wheel = true; propG.add(m); } break;
      case "front": if (o.k === "bag") { const m = box(20, 15, 12, 0, 0, 0, acc); m.userData.bag = true; } break;
    }
  });
}

function resize() {
  if (!host) return;
  const w = host.clientWidth || 300, h = host.clientHeight || w;
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
}
let ro = null;

/* Pone el visor dentro de el y lo encuadra para el ejercicio name. */
export function attach(el, name, mus) {
  if (!renderer) init();
  host = el; el.appendChild(renderer.domElement);
  /* fondo = color de la tarjeta que lo contiene (sin transparencia: algunos celulares la pintan negra) */
  let bg = getComputedStyle(el).backgroundColor;
  if (!bg || bg === "transparent" || /rgba\(.*,\s*0\)$/.test(bg)) bg = "#181D24";
  scene.background = new THREE.Color(bg);
  if (ro) ro.disconnect(); ro = new ResizeObserver(resize); ro.observe(el); resize();
  if (name !== curName) {
    curName = name; front = FRONTAL.has(name); lastProps = undefined; camAuto = true;
    cam.position.set(190, 150, 330); ctr.target.set(0, 70, 0); ctr.update();
  }
  muscles(mus);
}
export function owns(el) { return host === el && renderer && renderer.domElement.parentNode === el; }
export function release(el) { if (host === el) { host = null; if (ro) ro.disconnect(); renderer?.domElement.remove(); } }

/* b = build(pose) del motor del libro; props = pose.props */
export function draw(b, props) {
  if (!host) return;
  const hip1 = P(b.hip, HIPW), hip2 = P(b.hip, -HIPW), hipC = P(b.hip, 0), neckC = P(b.neck, 0), sh1 = P(b.neck, SHW), sh2 = P(b.neck, -SHW);
  const k1 = P(b.k1, HIPW), k2 = P(b.k2, -HIPW), a1 = P(b.a1, HIPW), a2 = P(b.a2, -HIPW), t1 = P(b.t1, HIPW + 1), t2 = P(b.t2, -HIPW - 1);
  const e1 = P(b.e1, SHW + 3), e2 = P(b.e2, -SHW - 3), w1 = P(b.w1, SHW - 2), w2 = P(b.w2, -SHW + 2), hd = P(b.head, 0);
  place(S.thigh1, hip1, k1); place(S.shin1, k1, a1); place(S.foot1, a1, t1);
  place(S.thigh2, hip2, k2); place(S.shin2, k2, a2); place(S.foot2, a2, t2);
  place(S.ua1, sh1, e1); place(S.fa1, e1, w1); place(S.ua2, sh2, e2); place(S.fa2, e2, w2);
  place(S.torso, hipC.clone().lerp(neckC, .12), hipC.clone().lerp(neckC, .92));
  place(S.pelvis, hip1, hip2); place(S.shoulders, sh1, sh2);
  place(S.neck, neckC, neckC.clone().lerp(hd, .35)); S.head.position.copy(hd);
  [hip1, hip2, k1, k2, a1, a2, sh1, sh2, e1, e2, w1, w2].forEach((v, i) => S.j[i].position.copy(v));
  /* sillas, barras y escalones: se rearman solo si cambian (mix interpola sus números); mochila y rueda siguen a las manos */
  const key = JSON.stringify((props || []).map(o => (o.t === "front" || o.t === "wheel") ? o.t + (o.k || "") : o));
  if (key !== lastProps) { buildProps(props); lastProps = key; }
  /* pared del lado de la cámara (15/12/2026): tapaba la figura; la cámara arranca del otro lado. Solo al abrir el ejercicio, no pisa lo que gire el usuario. */
  if (camAuto) { camAuto = false; const w = (props || []).find(o => o.t === "wall");
    if (w && w.x - CX > hipC.x) { cam.position.set(-190, 150, 330); ctr.update(); } }
  const mid = w1.clone().lerp(w2, .5);
  propG.children.forEach(m => {
    if (m.userData.bag) m.position.set(mid.x, mid.y - 6, mid.z);
    if (m.userData.wheel) m.position.set(mid.x, 9, mid.z);
  });
  const k = .5 + .5 * Math.sin(performance.now() / 380);
  HOT.emissiveIntensity = .2 + .45 * k; HOT2.emissiveIntensity = .15 + .35 * k;
  ctr.update(); renderer.render(scene, cam);
}

export function supported() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}
