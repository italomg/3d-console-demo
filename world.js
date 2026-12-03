// world.js — scene, crab, controls, interactions. Depends only on loadAivenData()'s return shape.
import * as THREE from 'three';
import { loadAivenData } from './api.js';

const $ = (id) => document.getElementById(id);
const ORANGE = 0xff5200;

// ---------------------------------------------------------------- renderer / camera
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2bb8cf);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
const CAM_OFFSET = new THREE.Vector3(60, 60, 60); // classic isometric
const camTarget = new THREE.Vector3();
let viewH = 30;
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h, false);
  camera.left = (-viewH * a) / 2; camera.right = (viewH * a) / 2;
  camera.top = viewH / 2; camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

scene.add(new THREE.HemisphereLight(0xfff6e0, 0x6aa7c9, 1.15));
const sun = new THREE.DirectionalLight(0xfff1d0, 2.1);
sun.position.set(18, 42, -12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 120 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
scene.add(sun);

// ---------------------------------------------------------------- helpers
const updaters = []; // (t, dt) => void
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...o });
function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
// screen-relative directions on the ground plane for our iso camera
const UP = new THREE.Vector3(-1, 0, -1).normalize();
const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const S = (sx, sy) => new THREE.Vector3().addScaledVector(RIGHT, sx).addScaledVector(UP, sy);

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.closePath();
}
// Camera-facing label sprite drawn on a canvas.
function label(text, o = {}) {
  const { sub = '', bg = '#8a5a2b', edge = '#5c3a17', fg = '#fff6df', subBg = '#ff5200', subFg = '#fff', height = 2.2, dot = null } = o;
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const F = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.font = `800 84px ${F}`;
  const tw = ctx.measureText(text).width;
  ctx.font = `800 44px ${F}`;
  const sw = sub ? ctx.measureText(sub).width + (dot ? 50 : 0) : 0;
  const W = Math.ceil(Math.max(tw, sw + 40) + 110), H = sub ? 236 : 160;
  c.width = W; c.height = H;
  ctx.fillStyle = edge; rr(ctx, 4, 4, W - 8, 148, 30); ctx.fill();
  ctx.fillStyle = bg; rr(ctx, 12, 12, W - 24, 126, 24); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.10)'; rr(ctx, 12, 12, W - 24, 50, 24); ctx.fill();
  ctx.font = `800 84px ${F}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillText(text, W / 2 + 3, 82);
  ctx.fillStyle = fg; ctx.fillText(text, W / 2, 78);
  if (sub) {
    ctx.font = `800 44px ${F}`;
    const bw = sw + 56, bx = (W - bw) / 2;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, bx, 150, bw, 76, 38); ctx.fill();
    ctx.fillStyle = subBg; rr(ctx, bx, 144, bw, 76, 38); ctx.fill();
    ctx.fillStyle = subFg; ctx.fillText(sub, W / 2 + (dot ? 22 : 0), 184);
    if (dot) { ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(bx + 42, 182, 15, 0, 7); ctx.fill(); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  const hgt = height * (H / 160);
  sp.scale.set(hgt * (W / H), hgt, 1);
  sp.renderOrder = 10;
  return sp;
}

// ---------------------------------------------------------------- props
function palm(x, z, s = 1, lean = 0.25) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  const trunkM = M(0x9a6b3c), leafM = M(0x3fae5a), leafM2 = M(0x2f9450);
  let p = new THREE.Vector3(0, 0, 0); const dir = Math.random() * 6.28;
  for (let i = 0; i < 6; i++) {
    const seg = mesh(cyl(0.3 - i * 0.025, 0.36 - i * 0.025, 1.0, 6), trunkM, p.x, p.y + 0.5, p.z, g);
    seg.rotation.z = Math.cos(dir) * lean * i * 0.3; seg.rotation.x = Math.sin(dir) * lean * i * 0.3;
    p.x -= Math.cos(dir) * lean * i * 0.26; p.z += Math.sin(dir) * lean * i * 0.26; p.y += 0.9;
  }
  const top = new THREE.Group(); top.position.copy(p); g.add(top);
  for (let i = 0; i < 7; i++) {
    const lg = new THREE.Group(); lg.rotation.y = (i / 7) * Math.PI * 2; top.add(lg);
    const geo = cone(0.75, 3.4, 4); geo.translate(0, 1.7, 0);
    const leaf = mesh(geo, i % 2 ? leafM : leafM2, 0, 0, 0, lg);
    leaf.scale.set(0.22, 1, 1); leaf.rotation.z = -(Math.PI / 2 + 0.38 + (i % 3) * 0.12);
  }
  mesh(sph(0.3, 6, 5), M(0x6b4423), 0.3, -0.25, 0.1, top); mesh(sph(0.3, 6, 5), M(0x6b4423), -0.2, -0.3, -0.25, top);
  const ph = Math.random() * 6;
  updaters.push((t) => { top.rotation.z = Math.sin(t * 1.3 + ph) * 0.05; top.rotation.x = Math.cos(t * 1.1 + ph) * 0.04; });
  return g;
}
function rock(x, z, s = 1, color = 0x8d949e) {
  const m = mesh(new THREE.DodecahedronGeometry(1, 0), M(color), x, 0.35 * s, z);
  m.scale.set(s * 1.2, s * 0.8, s); m.rotation.set(Math.random(), Math.random() * 6, Math.random());
  return m;
}
function tuft(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let i = 0; i < 5; i++) {
    const b = mesh(cone(0.12, 0.9 + Math.random() * 0.5, 4), M(0x7cc46a), (Math.random() - 0.5) * 0.5, 0.4, (Math.random() - 0.5) * 0.5, g);
    b.rotation.z = (Math.random() - 0.5) * 0.7; b.rotation.x = (Math.random() - 0.5) * 0.7;
  }
  return g;
}
function starfish(x, z, color = 0xff8fa3) {
  const g = new THREE.Group(); g.position.set(x, 0.06, z); g.rotation.y = Math.random() * 6;
  for (let i = 0; i < 5; i++) {
    const geo = cone(0.16, 0.55, 4); geo.translate(0, 0.27, 0);
    const a = mesh(geo, M(color), 0, 0, 0, g); a.rotation.x = Math.PI / 2; a.rotation.z = (i / 5) * Math.PI * 2;
    a.rotation.order = 'YZX'; a.rotation.set(Math.PI / 2, 0, 0); a.rotation.y = (i / 5) * Math.PI * 2;
  }
  return g;
}
// island base: sand disc + wet rim + foam rings
function island(R) {
  const g = new THREE.Group();
  const sand = mesh(cyl(R, R + 1.2, 1.2, 56), M(0xf4dca6), 0, -0.6, 0, g); sand.castShadow = false;
  const wet = mesh(cyl(R + 2.6, R + 4, 0.8, 56), M(0xe2c487), 0, -0.75, 0, g); wet.castShadow = false;
  const shallow = mesh(cyl(R + 7, R + 7, 0.1, 56), new THREE.MeshBasicMaterial({ color: 0x6fe0e2, transparent: true, opacity: 0.55 }), 0, -0.42, 0, g);
  shallow.castShadow = shallow.receiveShadow = false;
  for (let i = 0; i < 2; i++) {
    const foam = new THREE.Mesh(new THREE.RingGeometry(R + 2.2, R + 2.75, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
    foam.rotation.x = -Math.PI / 2; foam.position.y = -0.36 + i * 0.01; g.add(foam);
    updaters.push((t) => { const k = (t * 0.22 + i * 0.5) % 1; foam.scale.setScalar(1 + k * 0.13); foam.material.opacity = 0.75 * (1 - k); });
  }
  return g;
}
function barrier(x, z, ry = 0) { // red/white "no entry" barrier
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
  mesh(box(0.18, 1.1, 0.18), M(0x6b6f78), -1.1, 0.55, 0, g); mesh(box(0.18, 1.1, 0.18), M(0x6b6f78), 1.1, 0.55, 0, g);
  for (let i = 0; i < 6; i++) mesh(box(0.42, 0.32, 0.14), M(i % 2 ? 0xf2f2f2 : 0xd9534f), -1.05 + i * 0.42, 0.95, 0, g);
  return g;
}
function planksX(parent, x, y, z, w = 1.9) { // boarded-up cross
  const m = M(0x7b6a55);
  const a = mesh(box(w, 0.26, 0.1), m, x, y, z, parent); a.rotation.z = 0.5;
  const b = mesh(box(w, 0.26, 0.1), m, x, y, z + 0.06, parent); b.rotation.z = -0.5;
}
const CLOSED = { sub: 'CLOSED', bg: '#7d828c', edge: '#4d525c', fg: '#e9ebef', subBg: '#b9423c', height: 1.9 };

// ---------------------------------------------------------------- buildings (door on local +Z)
function servicesShack(locked) { // locked: the token may not list services (a permissions lock, not a closed product)
  const g = new THREE.Group();
  mesh(box(6.4, 0.3, 6), M(0xb9823f), 0, 0.15, 0, g); // deck
  mesh(box(5.4, 3.2, 4.6), M(0xfff1d6), 0, 1.9, -0.3, g);
  const roof = mesh(cone(4.6, 2.6, 4), M(ORANGE), 0, 4.8, -0.3, g); roof.rotation.y = Math.PI / 4;
  mesh(box(0.5, 0.9, 0.5), M(0xfff1d6), 1.3, 5.2, -1, g); // chimney
  const glow = locked ? M(0x4a3b2c, { roughness: 0.6 }) : new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffc24d, emissiveIntensity: 1.6 });
  mesh(box(1.9, 2.5, 0.2), M(0x8a5a2b), 0, 1.55, 2.0, g); // frame
  const door = mesh(box(1.5, 2.2, 0.12), glow, 0, 1.4, 2.08, g); door.castShadow = false;
  for (const sx of [-1.9, 1.9]) {
    const w = mesh(box(0.9, 0.9, 0.12), glow, sx, 2.2, 2.02, g); w.castShadow = false;
    mesh(box(1.1, 0.14, 0.3), M(ORANGE), sx, 1.65, 2.1, g);
    mesh(box(0.14, 1.9, 0.14), M(0x8a5a2b), sx * 1.45, 0.95, 2.75, g); // lantern post
    const l = mesh(sph(0.26, 8, 6), glow, sx * 1.45, 2.05, 2.75, g); l.castShadow = false;
  }
  mesh(box(2.2, 0.06, 1.3), M(ORANGE), 0, 0.33, 2.3, g); // welcome mat
  for (let i = 0; i < 6; i++) { const a = mesh(box(0.9, 0.12, 1.2), M(i % 2 ? 0xffffff : ORANGE), -2.25 + i * 0.9, 3.35, 2.4, g); a.rotation.x = 0.35; } // awning stripes
  if (locked) { // lights off, chains and a big padlock across the door
    const chain = M(0x3a3d44, { roughness: 0.5 });
    for (const rz of [0.75, -0.75]) { const c = mesh(box(3.1, 0.2, 0.16), chain, 0, 1.5, 2.2 + (rz > 0 ? 0 : 0.06), g); c.rotation.z = rz; }
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc933, emissive: 0xb37400, emissiveIntensity: 0.5, flatShading: true });
    mesh(box(0.85, 0.7, 0.3), gold, 0, 1.4, 2.36, g);
    const sh = mesh(new THREE.TorusGeometry(0.26, 0.08, 6, 12, Math.PI), chain, 0, 1.75, 2.36, g); sh.castShadow = false;
    mesh(box(0.12, 0.26, 0.34), M(0x3a2a08), 0, 1.38, 2.37, g); // keyhole
    // big floating padlock where the OPEN arrow would be, so the lock reads from across the village
    const big = new THREE.Group(); big.rotation.y = Math.PI / 4; g.add(big);
    mesh(box(1.5, 1.2, 0.5), gold, 0, 0, 0, big);
    const bs = mesh(new THREE.TorusGeometry(0.46, 0.13, 6, 14, Math.PI), chain, 0, 0.6, 0, big); bs.castShadow = false;
    mesh(box(0.2, 0.46, 0.56), M(0x3a2a08), 0, -0.05, 0, big);
    updaters.push((t) => { big.position.set(0, 5.6 + Math.sin(t * 2) * 0.15, 4.3); });
    const s = label('Services', { sub: 'LOCKED', subBg: '#d98a00', height: 2.3 }); s.position.set(0, 8.6, 0); g.add(s);
    return g;
  }
  const pl = new THREE.PointLight(0xffb040, 30, 12); pl.position.set(0, 2, 3.6); g.add(pl);
  // bobbing arrow
  const arrow = new THREE.Group(); arrow.scale.setScalar(1.6); g.add(arrow);
  const am = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffb300, emissiveIntensity: 0.8, flatShading: true });
  const head = mesh(cone(0.6, 0.9, 4), am, 0, 0, 0, arrow); head.rotation.x = Math.PI;
  mesh(box(0.4, 0.7, 0.4), am, 0, 0.75, 0, arrow);
  updaters.push((t) => { arrow.position.set(0, 5.2 + Math.sin(t * 4) * 0.4, 4.3); arrow.rotation.y = t * 2; pl.intensity = 30 + Math.sin(t * 3) * 6; });
  const s = label('Services', { sub: 'OPEN', subBg: '#1e9e55', height: 2.3 }); s.position.set(0, 8.6, 0); g.add(s);
  return g;
}
function lighthouse() { // Runtime
  const g = new THREE.Group(), grey = M(0xb4b8c0), dark = M(0x6f747e);
  mesh(cyl(2.6, 2.9, 0.6, 10), dark, 0, 0.3, 0, g);
  mesh(cyl(1.4, 2.1, 6.4, 10), grey, 0, 3.8, 0, g);
  mesh(cyl(1.82, 1.98, 1.1, 10), M(0x8a8f99), 0, 2.4, 0, g); mesh(cyl(1.56, 1.7, 1.1, 10), M(0x8a8f99), 0, 5.0, 0, g);
  mesh(cyl(1.9, 1.9, 0.25, 10), dark, 0, 7.1, 0, g);
  mesh(cyl(1.0, 1.0, 1.2, 8), M(0x3d424c, { roughness: 0.4 }), 0, 7.8, 0, g); // dead lamp
  mesh(cone(1.35, 1.1, 8), dark, 0, 8.95, 0, g);
  mesh(box(1.2, 1.9, 0.2), M(0x4a4e57), 0, 1.5, 2.05, g);
  planksX(g, 0, 1.6, 2.2);
  g.add(barrier(0, 3.6));
  const s = label('Runtime', CLOSED); s.position.set(0, 10.6, 0); g.add(s);
  return g;
}
function gateway() { // AI Gateway: a powered-down stone portal
  const g = new THREE.Group(), stone = M(0xa3a8b1), dark = M(0x6f747e);
  mesh(box(6.6, 0.5, 3), dark, 0, 0.25, 0, g);
  for (const sx of [-2.3, 2.3]) { mesh(box(1.2, 5, 1.4), stone, sx, 3, 0, g); mesh(sph(0.5, 6, 5), M(0x555a64, { roughness: 0.3 }), sx, 6.9, 0, g); mesh(box(1.5, 0.4, 1.7), dark, sx, 5.6, 0, g); }
  mesh(box(7, 0.9, 1.6), stone, 0, 6.2, 0, g);
  mesh(box(3.4, 4.9, 0.15), M(0x30343d, { roughness: 0.5 }), 0, 3, 0, g); // dead portal
  const chain = M(0x3a3d44);
  const c1 = mesh(box(4.9, 0.2, 0.2), chain, 0, 3, 0.75, g); c1.rotation.z = 0.8;
  const c2 = mesh(box(4.9, 0.2, 0.2), chain, 0, 3, 0.85, g); c2.rotation.z = -0.8;
  mesh(box(0.7, 0.8, 0.3), M(0xc9a23a), 0, 3, 0.95, g); // padlock
  g.add(barrier(0, 2.9));
  const s = label('AI Gateway', CLOSED); s.position.set(0, 9.3, 0); g.add(s);
  return g;
}
function burrows() { // Agents: boarded crab burrows
  const g = new THREE.Group(), mound = M(0xb3ab9b);
  const a = mesh(sph(3.2, 9, 7), mound, 0, 0, -0.4, g); a.scale.set(1.15, 0.85, 1);
  const b = mesh(sph(2, 8, 6), mound, 2.6, 0, 0.4, g); b.scale.y = 0.8;
  const c = mesh(sph(1.7, 8, 6), mound, -2.7, 0, 0.6, g); c.scale.y = 0.75;
  const hole = new THREE.MeshBasicMaterial({ color: 0x25221f });
  for (const [x, y, z, r] of [[0, 1.0, 2.55, 1.0], [2.7, 0.65, 2.15, 0.65], [-2.8, 0.55, 2.1, 0.55]]) {
    const h = mesh(new THREE.CircleGeometry(r, 12), hole, x, y, z, g); h.castShadow = false;
    planksX(g, x, y, z + 0.12, r * 2.3);
  }
  mesh(cyl(0.07, 0.07, 2.6, 5), M(0x6f747e), 1, 3.6, -0.6, g); mesh(box(1, 0.6, 0.06), M(0x8a8f99), 1.5, 4.5, -0.6, g); // limp flag
  g.add(barrier(0, 4.1));
  const s = label('Agents', CLOSED); s.position.set(0, 6.6, 0); g.add(s);
  return g;
}

// ---------------------------------------------------------------- crab
function buildCrab() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const om = M(ORANGE), dk = M(0xd43f00);
  const shell = mesh(sph(0.8, 12, 8), om, 0, 0.62, 0, body); shell.scale.set(1.2, 0.6, 0.9);
  const eyes = [];
  for (const sx of [-1, 1]) {
    mesh(cyl(0.07, 0.09, 0.5, 6), om, sx * 0.32, 1.1, 0.42, body);
    mesh(sph(0.21, 10, 8), M(0xffffff, { flatShading: false }), sx * 0.32, 1.42, 0.44, body);
    eyes.push(mesh(sph(0.1, 8, 6), M(0x0b1437, { flatShading: false }), sx * 0.32, 1.44, 0.61, body));
  }
  const smile = mesh(new THREE.TorusGeometry(0.2, 0.035, 4, 10, Math.PI), M(0x7a1f00), 0, 0.62, 0.72, body); smile.rotation.z = Math.PI;
  const claws = [], legs = [];
  for (const sx of [-1, 1]) {
    const cg = new THREE.Group(); cg.position.set(sx * 0.85, 0.65, 0.35); body.add(cg);
    const arm = mesh(box(0.6, 0.16, 0.16), dk, sx * 0.3, 0.12, 0.1, cg); arm.rotation.z = sx * 0.5;
    const big = mesh(sph(0.36, 8, 6), om, sx * 0.62, 0.42, 0.25, cg); big.scale.set(1, 1.25, 0.7);
    const top = new THREE.Group(); top.position.set(sx * 0.62, 0.62, 0.25); cg.add(top);
    const t1 = mesh(cone(0.17, 0.5, 5), om, sx * -0.14, 0.2, 0, top); t1.rotation.z = sx * 0.25;
    const t2 = mesh(cone(0.13, 0.4, 5), om, sx * 0.16, 0.16, 0, top); t2.rotation.z = sx * -0.35;
    claws.push({ cg, sx });
    for (let i = 0; i < 3; i++) {
      const lg = new THREE.Group(); lg.position.set(sx * 0.7, 0.55, -0.35 + i * 0.3); body.add(lg);
      const up = mesh(box(0.55, 0.11, 0.11), dk, sx * 0.25, 0.08, 0, lg); up.rotation.z = sx * 0.45;
      const lo = mesh(box(0.1, 0.62, 0.1), dk, sx * 0.52, -0.2, 0, lg); lo.rotation.z = sx * 0.2;
      legs.push({ lg, sx, i });
    }
  }
  g.scale.setScalar(1.25);
  g.userData = { body, claws, legs, eyes, walk: 0 };
  return g;
}
const crab = buildCrab(); scene.add(crab);
let crabMoving = false, crabYaw = Math.PI / 4;
updaters.push((t, dt) => {
  const u = crab.userData; u.walk += dt * (crabMoving ? 22 : 0);
  u.body.position.y = crabMoving ? Math.abs(Math.sin(u.walk * 0.5)) * 0.12 : Math.sin(t * 2.5) * 0.04;
  u.body.rotation.z = crabMoving ? Math.sin(u.walk * 0.5) * 0.07 : 0;
  for (const { lg, sx, i } of u.legs) {
    const ph = u.walk + i * 2.1 + (sx > 0 ? 0 : Math.PI);
    lg.rotation.z = crabMoving ? Math.sin(ph) * 0.4 : Math.sin(t * 2 + i) * 0.04;
    lg.rotation.y = crabMoving ? Math.cos(ph) * 0.25 : 0;
  }
  for (const { cg, sx } of u.claws) cg.rotation.z = sx * (crabMoving ? Math.sin(u.walk * 0.5) * 0.18 : Math.max(0, Math.sin(t * 1.7 + sx)) * 0.3);
  let d = crabYaw - crab.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
  crab.rotation.y += d * Math.min(1, dt * 12);
});

// ---------------------------------------------------------------- elephant (PostgreSQL)
function buildElephant() {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const blue = M(0x4f9be0), blueD = M(0x3a7fc4), blueL = M(0x9fd0f7), white = M(0xffffff, { flatShading: false });
  const body = mesh(sph(1.5, 12, 9), blue, 0, 2.05, 0, inner); body.scale.set(1, 0.92, 1.22);
  for (const [x, z] of [[-0.8, 1], [0.8, 1], [-0.8, -1], [0.8, -1]]) {
    mesh(cyl(0.44, 0.48, 1.4, 8), blueD, x, 0.7, z, inner);
    mesh(cyl(0.5, 0.5, 0.16, 8), M(0xe9f4ff), x, 0.08, z, inner);
  }
  const tail = mesh(cyl(0.06, 0.09, 0.9, 5), blueD, 0, 2.1, -1.95, inner); tail.rotation.x = -0.7;
  const head = new THREE.Group(); head.position.set(0, 2.85, 1.65); inner.add(head);
  mesh(sph(1.08, 12, 9), blue, 0, 0, 0, head);
  const ears = [];
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(sx * 0.8, 0.2, -0.15); head.add(eg);
    const e = mesh(sph(1.0, 10, 8), blueD, sx * 0.75, 0, 0, eg); e.scale.set(1, 1.15, 0.16);
    const ei = mesh(sph(0.72, 10, 8), blueL, sx * 0.75, 0, 0.1, eg); ei.scale.set(1, 1.15, 0.12);
    ears.push({ eg, sx });
    mesh(sph(0.22, 10, 8), white, sx * 0.45, 0.28, 0.9, head);
    mesh(sph(0.12, 8, 6), M(0x0b1437, { flatShading: false }), sx * 0.45, 0.28, 1.08, head);
    const blush = mesh(sph(0.2, 8, 6), M(0xf7a8c0), sx * 0.72, -0.12, 0.72, head); blush.scale.z = 0.4;
    const tusk = mesh(cone(0.11, 0.6, 6), white, sx * 0.4, -0.55, 0.95, head); tusk.rotation.x = Math.PI / 2 - 0.35;
  }
  // trunk: chain of joints so it can curl
  const joints = []; let parent = head; const N = 6, L = 0.4;
  for (let i = 0; i < N; i++) {
    const j = new THREE.Group(); j.position.set(0, i ? -L : -0.2, i ? 0 : 0.9); parent.add(j);
    const r0 = 0.34 - i * 0.03, r1 = 0.34 - (i + 1) * 0.03;
    mesh(cyl(r0, r1, L + 0.06, 8), i % 2 ? blue : blueD, 0, -L / 2, 0, j);
    joints.push(j); parent = j;
  }
  const key = new THREE.Group(); key.position.set(0, -L - 0.25, 0); parent.add(key); // golden key appears on handover
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc933, emissive: 0xffa200, emissiveIntensity: 0.6, flatShading: true });
  mesh(new THREE.TorusGeometry(0.22, 0.08, 6, 10), gold, 0, 0, 0, key); mesh(box(0.1, 0.7, 0.1), gold, 0, -0.55, 0, key);
  mesh(box(0.28, 0.1, 0.1), gold, 0.14, -0.8, 0, key); mesh(box(0.2, 0.1, 0.1), gold, 0.1, -0.62, 0, key);
  key.visible = false;
  const REST = [-0.95, 0.4, 0.3, 0.05, -0.35, -0.55], RAISED = [-1.5, -0.35, -0.25, -0.2, -0.15, -0.1];
  const st = { raise: 0, target: 0, hop: 0, ph: Math.random() * 6 };
  updaters.push((t, dt) => {
    st.raise += (st.target - st.raise) * Math.min(1, dt * 7);
    st.hop = Math.max(0, st.hop - dt);
    const k = st.raise;
    joints.forEach((j, i) => { j.rotation.x = REST[i] * (1 - k) + RAISED[i] * k + Math.sin(t * 1.6 + i * 0.6 + st.ph) * 0.07 * (1 - k); j.rotation.z = Math.sin(t * 1.1 + i * 0.5 + st.ph) * 0.06; });
    key.visible = k > 0.5; key.rotation.y = t * 3;
    inner.position.y = Math.abs(Math.sin(st.hop * Math.PI * 2.5)) * st.hop * 1.6;
    inner.scale.y = 1 + Math.sin(t * 2 + st.ph) * 0.015;
    head.rotation.z = Math.sin(t * 0.9 + st.ph) * 0.06; head.rotation.x = -k * 0.25;
    for (const { eg, sx } of ears) eg.rotation.y = sx * (0.25 + Math.sin(t * 2.2 + st.ph) * 0.22 + k * 0.4);
    tail.rotation.z = Math.sin(t * 5) * 0.4;
  });
  g.userData.st = st;
  return g;
}
function buildCrate() {
  const g = new THREE.Group();
  mesh(box(2.2, 2.2, 2.2), M(0xb07a3f), 0, 1.1, 0, g);
  mesh(box(2.4, 0.3, 2.4), M(0x8a5a2b), 0, 2.1, 0, g); mesh(box(2.4, 0.3, 2.4), M(0x8a5a2b), 0, 0.2, 0, g);
  g.userData.st = { target: 0, hop: 0 };
  return g;
}

// ---------------------------------------------------------------- areas
const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x2bb8cf, roughness: 0.6 }));
water.rotation.x = -Math.PI / 2; water.position.y = -0.5; water.receiveShadow = true; scene.add(water);

const areas = {};
let area = null;
function makeArea(name, title, R, zoom) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  return (areas[name] = { name, title, group, R, zoom, colliders: [], inter: [] });
}
const addCol = (a, x, z, r) => a.colliders.push({ x, z, r });
function addInter(a, obj, x, z, r, prompt, action) { const it = { obj, x, z, r, prompt, action }; a.inter.push(it); return it; }

function buildTerrain(a, R) {
  const g = a.group; g.add(island(R));
  const put = (o, r) => { g.add(o); if (r) addCol(a, o.position.x, o.position.z, r); };
  const P = (sx, sy) => S(sx, sy);
  let p;
  for (const [sx, sy, s] of [[0, 19, 1.25], [-4.5, 20, 1], [5, 20.5, 0.9], [-21, -3, 1.1], [21.5, -1, 1], [-7, -20, 1.15], [4, -21, 0.95], [-19, 9, 0.9]]) { p = P(sx, sy); put(palm(p.x, p.z, s), 0.7); }
  for (const [sx, sy, s] of [[-20, -11, 1.3], [-18.6, -12.7, 0.8], [20, -12, 1.1], [9, 19, 1.2], [-9.5, 19, 0.9], [-2, -22, 1.0], [22, 6, 0.8]]) { p = P(sx, sy); put(rock(p.x, p.z, s), s * 1.1); }
  for (const [sx, sy] of [[-6, -10], [7, -12], [-20, 3], [19, 3], [-2, 17], [3, 17.5], [-11, -6], [12, -5], [0, -17], [-16, 14], [15.5, 14]]) { p = P(sx, sy); put(tuft(p.x, p.z)); }
  for (const [sx, sy, c] of [[4, -8, 0xff8fa3], [-8, -14, 0xffb347], [16, -13, 0xff8fa3], [-22, -8, 0xffd166]]) { p = P(sx, sy); put(starfish(p.x, p.z, c)); }
}

function buildVillage(data) {
  const a = makeArea('village', data.ok ? 'Village' : 'Deserted beach', 25, 31);
  buildTerrain(a, 25);
  const g = a.group;
  if (!data.ok) {
    // demo case 1: nobody home. Just a lonely signpost.
    const sp = new THREE.Group(); const p = S(4, 5); sp.position.set(p.x, 0, p.z); sp.rotation.y = Math.PI / 4; g.add(sp);
    const post = mesh(box(0.25, 3, 0.25), M(0x8a5a2b), 0, 1.5, 0, sp); post.rotation.z = 0.08;
    const brd = mesh(box(2.6, 1, 0.16), M(0xb9823f), 0.1, 2.6, 0.1, sp); brd.rotation.z = -0.1;
    const s = label('Nobody here…', { sub: 'no API access', subBg: '#b9423c', height: 1.5 }); s.position.set(0, 4.9, 0); sp.add(s);
    addCol(a, p.x, p.z, 0.6);
    addInter(a, sp, p.x, p.z, 3.2, 'read the sign', () => toast(`"No token, no village." — ${data.reason}`));
    return a;
  }
  // sandy path hub
  const denied = data.servicesDenied; // e.g. "missing scopes: services:read"
  const hub = mesh(cyl(4.2, 4.2, 0.06, 24), M(0xe9cd8f), 0, 0.03, 0, g); hub.castShadow = false;
  const places = [
    { make: () => servicesShack(!!denied), x: 3, z: -12.5, ry: 0, r: 3.9, open: true, name: 'Services' },
    { make: lighthouse, x: 20, z: 0, ry: 0, r: 3.0, name: 'Runtime' },
    { make: gateway, x: -12.5, z: 3, ry: Math.PI / 2, r: 3.2, name: 'AI Gateway' },
    { make: burrows, x: -5, z: 17, ry: Math.PI / 2, r: 4.0, name: 'Agents' },
  ];
  for (const pl of places) {
    const b = pl.make(); b.position.set(pl.x, 0, pl.z); b.rotation.y = pl.ry; g.add(b);
    addCol(a, pl.x, pl.z, pl.r);
    const front = new THREE.Vector3(Math.sin(pl.ry), 0, Math.cos(pl.ry));
    const ix = pl.x + front.x * (pl.r + 1.2), iz = pl.z + front.z * (pl.r + 1.2);
    // stepping stones from hub
    for (let k = 0.3; k < 0.95; k += 0.16) { const st = mesh(cyl(0.55, 0.55, 0.08, 7), M(0xd9b877), ix * k, 0.04, iz * k, g); st.castShadow = false; st.rotation.y = k * 9; }
    if (pl.open && denied) addInter(a, b, ix, iz, 3.4, 'try the door', () => toast(/^missing scope/.test(denied) ? `Locked — token is ${denied}` : `Services are locked — ${denied}`));
    else if (pl.open) addInter(a, b, ix, iz, 3.4, 'enter Services', () => travel('lagoon'));
    else addInter(a, b, ix, iz, 3.4, `knock on ${pl.name}`, () => toast(`${pl.name} — Unavailable`));
  }
  return a;
}

const elephants = [];
let exitSign = null; // hidden while the credentials card is open (it would poke out from behind the card)
function buildLagoon(data) {
  const R = 13, a = makeArea('lagoon', 'Services lagoon', R, 21), g = a.group;
  g.add(island(R));
  // pond
  const pp = S(0, 7.2);
  const pond = mesh(cyl(4.4, 4.4, 0.08, 28), new THREE.MeshStandardMaterial({ color: 0x3fc3e0, roughness: 0.3 }), pp.x, 0.04, pp.z, g); pond.castShadow = false;
  const rim = mesh(cyl(4.9, 4.9, 0.05, 28), M(0xe2c487), pp.x, 0.02, pp.z, g); rim.castShadow = false;
  for (const [dx, dz, r] of [[1.5, 0.8, 0.7], [-1.6, -0.6, 0.55], [0.2, -2, 0.45]]) { const l = mesh(cyl(r, r, 0.06, 9), M(0x4fb96a), pp.x + dx, 0.1, pp.z + dz, g); l.castShadow = false; }
  addCol(a, pp.x, pp.z, 4.6);
  // fence with a gate gap toward the camera (angle PI/4)
  const wood = M(0xb9823f), woodD = M(0x8a5a2b), FR = R - 1, n = 30, gate = -0.2;
  const pts = [];
  for (let i = 0; i < n; i++) { const ang = gate + 0.24 + (i / (n - 1)) * (Math.PI * 2 - 0.48); pts.push([Math.cos(ang) * FR, Math.sin(ang) * FR]); }
  pts.forEach(([x, z], i) => {
    mesh(box(0.28, 1.5, 0.28), woodD, x, 0.75, z, g);
    if (i) { const [px, pz] = pts[i - 1], len = Math.hypot(x - px, z - pz);
      for (const y of [0.6, 1.1]) { const r = mesh(box(len, 0.14, 0.1), wood, (x + px) / 2, y, (z + pz) / 2, g); r.rotation.y = -Math.atan2(z - pz, x - px); } }
  });
  // exit gate
  const gg = new THREE.Group(); gg.position.set(Math.cos(gate) * FR, 0, Math.sin(gate) * FR); gg.rotation.y = Math.PI / 2 - gate; g.add(gg);
  mesh(box(0.45, 3.6, 0.45), woodD, -2.2, 1.8, 0, gg); mesh(box(0.45, 3.6, 0.45), woodD, 2.2, 1.8, 0, gg);
  mesh(box(5.4, 0.5, 0.55), wood, 0, 3.7, 0, gg);
  const ex = label('Village', { sub: 'EXIT', height: 1.5 }); ex.position.set(0, 5.2, 0); gg.add(ex); exitSign = ex;
  const mat = mesh(box(3.4, 0.06, 1.6), M(ORANGE), 0, 0.04, -0.4, gg); mat.castShadow = false;
  addInter(a, gg, Math.cos(gate) * (FR - 1.6), Math.sin(gate) * (FR - 1.6), 3, 'go back to the village', () => travel('village'));
  // decoration
  let p = S(-9.5, 3); g.add(palm(p.x, p.z, 0.95)); addCol(a, p.x, p.z, 0.7);
  p = S(9.5, 3.5); g.add(palm(p.x, p.z, 1.05)); addCol(a, p.x, p.z, 0.7);
  p = S(-9, -1); g.add(rock(p.x, p.z, 0.9)); addCol(a, p.x, p.z, 1);
  for (const [sx, sy] of [[-7, -4], [5, 6.5], [-5.5, 7.5], [8, -1]]) { p = S(sx, sy); g.add(tuft(p.x, p.z)); }
  p = S(-6, -2); g.add(starfish(p.x, p.z));
  // one creature per service
  const list = data.ok ? data.services : [];
  list.forEach((svc, i) => {
    const isPg = svc.type === 'pg';
    const e = isPg ? buildElephant() : buildCrate();
    const pos = S((i - (list.length - 1) / 2) * 6.5, 1);
    const ry = Math.PI / 4 + 0.5, fx = Math.sin(ry), fz = Math.cos(ry);
    e.position.set(pos.x, 0, pos.z); e.rotation.y = ry; g.add(e);
    const running = svc.state === 'RUNNING';
    const tag = label(svc.name, { sub: svc.state, dot: running ? '#7dffb0' : '#ffd166', bg: '#16224f', edge: '#0b1437', fg: '#ffffff', subBg: running ? '#1e9e55' : '#8a6a3a', height: 1.35 });
    tag.position.set(0, isPg ? 6.3 : 4.2, 0); e.add(tag);
    updaters.push((t) => { tag.position.y = (isPg ? 6.3 : 4.2) + Math.sin(t * 2 + i) * 0.12; });
    addCol(a, pos.x, pos.z, isPg ? 2.3 : 1.8);
    addCol(a, pos.x + fx * 1.8, pos.z + fz * 1.8, isPg ? 1.5 : 0); // head/trunk sticks out
    addInter(a, e, pos.x + fx * 2.2, pos.z + fz * 2.2, 4.4, `ask ${svc.name} for its credentials`, () => handOver(svc, e));
    elephants.push(e);
  });
  return a;
}

// ---------------------------------------------------------------- UI: toast, prompt, creds, travel
let toastT = 0;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }

let panelOpen = false, activeCreature = null, showPw = false, currentSvc = null;
const mask = (s) => '•'.repeat(Math.min(16, String(s).length));
function renderCreds() {
  const s = currentSvc, p = s.params || {}, uri = s.uri || '';
  // the API returns an empty / "[REDACTED]" password when the visitor may not read credentials
  const pw = p.password && !/redacted/i.test(String(p.password)) ? String(p.password) : '';
  const uriShown = showPw || !pw ? uri : uri.replace(pw, mask(pw));
  const rows = [['Host', p.host], ['Port', p.port], ['User', p.user], ['Password', pw, true], ['Database', p.dbname], ['SSL mode', p.sslmode], ['Service URI', uri, false, uriShown]];
  const box = $('creds-rows'); box.innerHTML = '';
  for (let [k, v, secret, shown] of rows) {
    const missing = v === undefined || v === null || v === '';
    if (missing) v = '';
    const row = document.createElement('div'); row.className = 'row';
    const kk = document.createElement('div'); kk.className = 'k'; kk.textContent = k;
    const vv = document.createElement('div'); vv.className = 'v';
    vv.textContent = missing ? (secret ? 'hidden — no permission' : '—') : secret ? (showPw ? v : mask(v)) : (shown ?? v);
    if (missing) vv.style.opacity = '.55';
    const bb = document.createElement('div'); bb.className = 'btns';
    if (missing) { row.append(kk, vv, bb); box.append(row); continue; }
    if (secret) { const t = document.createElement('button'); t.textContent = showPw ? 'Hide' : 'Show'; t.id = 'pw-toggle'; t.onclick = () => { showPw = !showPw; renderCreds(); }; bb.append(t); }
    const c = document.createElement('button'); c.textContent = 'Copy';
    c.onclick = async () => {
      try { await navigator.clipboard.writeText(String(v)); }
      catch { const ta = document.createElement('textarea'); ta.value = String(v); document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
      c.textContent = 'Copied'; c.classList.add('done'); setTimeout(() => { c.textContent = 'Copy'; c.classList.remove('done'); }, 1200);
    };
    bb.append(c); row.append(kk, vv, bb); box.append(row);
  }
}
function handOver(svc, creature) {
  currentSvc = svc; showPw = false; activeCreature = creature;
  creature.userData.st.target = 1; creature.userData.st.hop = 1;
  $('creds-title').textContent = `${svc.name} hands you the keys`;
  $('creds-sub').innerHTML = '';
  $('creds-sub').append([svc.type === 'pg' ? 'PostgreSQL' : svc.type, svc.plan, svc.cloud].filter(Boolean).join(' · ') + ' · ');
  const st = document.createElement('span'); st.className = 'run'; st.textContent = svc.state; $('creds-sub').append(st);
  renderCreds();
  setTimeout(() => { $('creds').classList.add('on'); }, 350);
  panelOpen = true; if (exitSign) exitSign.visible = false;
}
function closeCreds() {
  if (!panelOpen) return;
  panelOpen = false; $('creds').classList.remove('on'); if (exitSign) exitSign.visible = true;
  if (activeCreature) activeCreature.userData.st.target = 0;
}
$('creds-close').onclick = closeCreds;

function setArea(name, instant) {
  if (area) area.group.visible = false;
  area = areas[name]; area.group.visible = true;
  $('area').textContent = area.title;
  viewH = area.zoom; resize();
  let p;
  if (name === 'lagoon') p = new THREE.Vector3(7.6, 0, -1.5);
  else if (instant) p = S(0, -3);
  else p = new THREE.Vector3(3, 0, -6.3); // in front of the Services door
  crab.position.copy(p); camTarget.copy(focus());
}
let travelling = false;
function travel(name) {
  if (travelling) return; travelling = true; closeCreds();
  $('fade').classList.add('on');
  setTimeout(() => { setArea(name); $('fade').classList.remove('on'); travelling = false; }, 380);
}
// camera looks slightly "up-screen" of the crab so there is room for tall things and the HUD
function focus() { return crab.position.clone().addScaledVector(UP, area && area.name === 'lagoon' ? 4.5 : 3).addScaledVector(RIGHT, panelOpen ? 6 : 0); }

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'escape') return closeCreds();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'e' || k === ' ' || k === 'enter') return interact();
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

let near = null;
function interact() {
  if (!area || travelling) return;
  if (panelOpen) return closeCreds();
  if (near) near.action();
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(ev) {
  if (!area) return null;
  ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(area.inter.map((i) => i.obj), true)[0];
  if (!hit) return null;
  return area.inter.find((i) => { let o = hit.object; while (o) { if (o === i.obj) return true; o = o.parent; } return false; });
}
$('scene').addEventListener('click', (ev) => { if (panelOpen || travelling) return; const it = pick(ev); if (!it) return; if (it === near) it.action(); else toast('Too far — scuttle closer first'); });
$('scene').addEventListener('mousemove', (ev) => { $('scene').style.cursor = !panelOpen && pick(ev) ? 'pointer' : 'default'; });

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const SPEED = 9.5;
function step() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (area) {
    let mx = 0, my = 0;
    if (!panelOpen && !travelling) {
      if (keys.has('w') || keys.has('arrowup')) my += 1;
      if (keys.has('s') || keys.has('arrowdown')) my -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    }
    crabMoving = !!(mx || my);
    if (crabMoving) {
      const d = S(mx, my).normalize();
      const p = crab.position; p.addScaledVector(d, SPEED * dt);
      const lim = area.R - 1.3, len = Math.hypot(p.x, p.z);
      if (len > lim) { p.x *= lim / len; p.z *= lim / len; }
      for (const c of area.colliders) {
        const dx = p.x - c.x, dz = p.z - c.z, dd = Math.hypot(dx, dz), min = c.r + 0.9;
        if (c.r && dd < min && dd > 1e-4) { p.x = c.x + (dx / dd) * min; p.z = c.z + (dz / dd) * min; }
      }
      // crabs walk sideways: align the body's side axis with the movement, keep the face toward the camera
      const y1 = Math.atan2(-d.z, d.x), cands = [y1, y1 + Math.PI];
      const score = (y) => (Math.sin(y) + Math.cos(y)) * 0.707 + 0.35 * Math.cos(y - crabYaw);
      const best = score(cands[0]) >= score(cands[1]) ? cands[0] : cands[1];
      let off = best - Math.PI / 4; off = Math.atan2(Math.sin(off), Math.cos(off));
      crabYaw = Math.PI / 4 + Math.max(-0.7, Math.min(0.7, off));
    }
    // nearest interactable
    near = null; let best = 1e9;
    for (const it of area.inter) { const dd = Math.hypot(crab.position.x - it.x, crab.position.z - it.z); if (dd < it.r && dd < best) { best = dd; near = it; } }
    const pr = $('prompt');
    if (near && !panelOpen && !travelling) { pr.innerHTML = `Press <kbd>E</kbd> to ${near.prompt}`; pr.classList.add('on'); } else pr.classList.remove('on');
    camTarget.lerp(focus(), Math.min(1, dt * 5));
    camera.position.copy(camTarget).add(CAM_OFFSET); camera.lookAt(camTarget);
  }
  for (const u of updaters) u(t, dt);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(step);
resize();

// ---------------------------------------------------------------- boot
(async function boot() {
  let data;
  try { data = await loadAivenData(); } catch (e) { data = { ok: false, reason: String(e?.message || e) }; }
  try { buildVillage(data); if (data.ok) buildLagoon(data); }
  catch (e) { // never get stuck on the loading screen: fall back to the empty beach
    console.error(e);
    for (const a of Object.values(areas)) scene.remove(a.group);
    data = { ok: false, reason: `scene error: ${e?.message || e}` };
    buildVillage(data);
  }
  setArea('village', true);
  const st = $('status');
  if (data.ok) {
    st.classList.add('ok');
    const denied = data.servicesDenied;
    $('status-text').textContent = `Project: ${data.project} · ${denied ? 'services locked' : `${data.services.length} service${data.services.length === 1 ? '' : 's'}`}`;
    // the token's scopes as pills, plus the missing ones (from "missing scopes: a, b") in red
    const missing = /^missing scopes?:/.test(denied || '') ? denied.replace(/^[^:]*:/, '').split(',').map((s) => s.trim()).filter(Boolean) : [];
    const pill = (text, cls) => { const el = document.createElement('span'); el.className = cls; el.textContent = text; $('scopes').append(el); };
    if ((data.scopes || []).length || missing.length) pill('scopes', 'lbl');
    for (const s of data.scopes || []) pill(s, 'scope');
    for (const s of missing) pill(`✕ ${s}`, 'scope missing');
  }
  else { st.classList.add('bad'); $('status-text').textContent = `No access to Aiven API — ${data.reason}`; }
  $('loading').classList.add('off');

  // debug hooks (handy for demos and screenshots)
  window.__debug = {
    data, crab, areas, THREE, camera,
    get area() { return area.name; },
    teleport(x, z) { crab.position.set(x, 0, z); camTarget.copy(focus()); },
    goto(name) { setArea(name); },            // instant area switch: 'village' | 'lagoon'
    enterServices() { travel('lagoon'); },
    exit() { travel('village'); },
    interact,
    openCreds(i = 0) { if (data.ok) handOver(data.services[i], elephants[i]); },
    closeCreds,
    near: () => near && near.prompt,
  };
})();
