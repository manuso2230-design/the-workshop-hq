/* The Workshop HQ v2 — 3D world engine (Three.js r160). Solo when opened as a file; multiplayer when served by server.py. */
(function () {
'use strict';
const D = window.WORKSHOP_DATA;
const T = window.THREE;
const $ = (id) => document.getElementById(id);
const SERIF = 'Georgia, "Times New Roman", serif';
const COL = { brown: '#1c1410', brown2: '#2a1e17', cream: '#f1e6cf', paper: '#efe3c8', gold: '#d9a54a', gold2: '#f3c76b', red: '#b3232a', ink: '#3a2a1e' };
const TIER = { Common: 0xc9ced6, Rare: 0x3b82f6, Epic: 0x9b5cf0, Legendary: 0xe0a82e };
const IS_TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
if (IS_TOUCH) document.body.classList.add('touch');

function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ================= renderer / scene =================
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
// phones, tablets and modest computers start in light mode (no glow, no shadows, simpler materials)
const WEAK = IS_TOUCH || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory !== undefined && navigator.deviceMemory <= 4);
let quality = WEAK ? 'low' : 'high';
const _down = new Map();
function lite(root) {
  if (quality !== 'low' || !root) return root;
  const conv = (m) => { if (!m || !m.isMeshPhysicalMaterial) return m; let d = _down.get(m); if (!d) { d = new T.MeshStandardMaterial(); d.copy(m); _down.set(m, d); } return d; };
  root.traverse(o => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); });
  return root;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.25 : 1));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8; // SOFT_WORLD: less glare overall
renderer.shadowMap.enabled = quality === 'high';
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // shadows refreshed a few times per second, not every frame
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const el = document.getElementById('toast'); if (el) { el.textContent = 'The graphics card needed a reset. Reloading\u2026'; el.classList.add('on'); } setTimeout(() => location.reload(), 1500); });
$('app').appendChild(renderer.domElement);
const scene = new T.Scene();
scene.background = new T.Color(0x070914);
scene.fog = new T.Fog(0x090b18, 40, 110);
const camera = new T.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 300);
camera.rotation.order = 'YXZ';
const MAXANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

// soft studio environment for reflections (port of three's RoomEnvironment)
(function env() {
  const s = new T.Scene(); const geo = new T.BoxGeometry();
  const room = new T.Mesh(geo, new T.MeshStandardMaterial({ side: T.BackSide, color: 0x806040 })); room.position.set(-0.757, 13.219, 0.717); room.scale.set(31.7, 28.3, 28.6); s.add(room);
  const pl = new T.PointLight(0xffe0b0, 900, 28, 2); pl.position.set(0.4, 16.2, 0.3); s.add(pl);
  const L = (i, p, sc) => { const m = new T.MeshBasicMaterial(); m.color.setScalar(i); const b = new T.Mesh(geo, m); b.position.set(...p); b.scale.set(...sc); s.add(b); };
  L(50, [-16.1, 14.4, 8.2], [0.1, 2.4, 2.7]); L(50, [-16.1, 18.0, -8.2], [0.1, 2.4, 2.7]); L(17, [14.9, 12.2, -1.8], [0.15, 4.3, 6.3]); L(43, [-0.5, 8.9, 14.5], [4.4, 5.4, 0.09]); L(20, [3.2, 11.5, -12.5], [2.5, 2, 0.1]); L(100, [0, 20, 0], [1, 0.1, 1]);
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0.04).texture; pm.dispose();
})();

// real studio HDR (Poly Haven, CC0) replaces the synthetic environment once it has loaded
function loadHDR() { const X = window.THREE_X; const src = (window.WORKSHOP_DATA.tex || {}).hdr; if (!X || !src) return;
  try { new X.RGBELoader().load(src, (tex) => { tex.mapping = T.EquirectangularReflectionMapping; const pm = new T.PMREMGenerator(renderer); const env = pm.fromEquirectangular(tex).texture; scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if ('envMapIntensity' in m) m.envMapIntensity *= 0.7; }); }); const old = scene.environment; scene.environment = env; if (old) old.dispose(); tex.dispose(); pm.dispose(); }); } catch (e) { } }
let composer = null, bloom = null;
function setupBloom() { const X = window.THREE_X; if (!X || composer) return; try {
  composer = new X.EffectComposer(renderer); composer.addPass(new X.RenderPass(scene, camera));
  bloom = new X.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.1, 0.4, 0.95); composer.addPass(bloom); composer.addPass(new X.OutputPass()); } catch (e) { composer = null; } }
T.DefaultLoadingManager.onProgress = (url, done, total) => { const el = document.getElementById('loadinfo'); if (el) el.textContent = done < total ? `Loading the Workshop\u2026 ${Math.round(done / total * 100)}%` : 'Ready'; };
T.DefaultLoadingManager.onLoad = () => { const el = document.getElementById('loadinfo'); if (el) el.textContent = 'Ready'; };
// ================= helpers =================
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = MAXANISO;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.userData = { canvas: c, ctx };
  return t;
}
const loader = new T.TextureLoader();
const texCache = {};
function imgTex(src, opts) {
  // one decode + one GPU upload per image; clones share it (different repeat is fine)
  let e = texCache[src];
  if (!e) { e = texCache[src] = { loaded: false, list: [] }; e.base = loader.load(src, () => { e.loaded = true; e.list.forEach(t => { t.needsUpdate = true; }); }); }
  // share the decoded image without flagging an upload before it exists (avoids "no image data" warnings)
  const t = new T.Texture(); t.source = e.base.source; e.list.push(t); if (e.loaded) t.needsUpdate = true;
  t.anisotropy = MAXANISO; opts = opts || {};
  t.colorSpace = opts.linear ? T.NoColorSpace : T.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}
const TX = D.tex || {};
const std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: 0.82, metalness: 0, envMapIntensity: 0.3 }, o));
const lam = (color, extra) => std(Object.assign({ color }, extra || {}));
const basic = (map) => new T.MeshBasicMaterial({ map, toneMapped: false });
function shade(m, cast, recv) { m.castShadow = !!cast; m.receiveShadow = recv !== false; return m; }
function box(w, h, d, mat, x, y, z, parent) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); (parent || scene).add(m); return shade(m, true); }
function cyl(rt, rb, h, mat, x, y, z, parent, seg) { const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 20), mat); m.position.set(x, y, z); (parent || scene).add(m); return shade(m, true); }
function sph(r, mat, x, y, z, parent) { const m = new T.Mesh(new T.SphereGeometry(r, 20, 14), mat); m.position.set(x, y, z); (parent || scene).add(m); return shade(m, true); }
function wrap(ctx, text, maxW) { const words = String(text).split(/\s+/); const lines = []; let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; } if (line) lines.push(line); return lines; }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function initials(name) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase(); }
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ================= materials (real textures) =================
function woodMat(rx, ry, tint, rough) {
  return std({ color: tint || 0xffffff, map: imgTex(TX.wood, { repeat: [rx, ry] }), bumpMap: imgTex(TX.woodBump, { repeat: [rx, ry], linear: true }), bumpScale: 0.6, roughnessMap: imgTex(TX.woodRough, { repeat: [rx, ry], linear: true }), roughness: rough || 0.9 });
}
function brickMat(rx, ry, tint) {
  return std({ color: tint || 0xffffff, map: imgTex(TX.brick, { repeat: [rx, ry] }), bumpMap: imgTex(TX.brickBump, { repeat: [rx, ry], linear: true }), bumpScale: 1.2, roughnessMap: imgTex(TX.brickRough, { repeat: [rx, ry], linear: true }), roughness: 1 });
}
const wallpaper = canvasTex(512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#14402f'); gr.addColorStop(1, '#0f3226'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = rng(4); for (let i = 0; i < 5000; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.05)'; g.fillRect(r() * w, r() * h, 2, 2); }
  g.strokeStyle = 'rgba(214,170,90,.6)'; g.fillStyle = 'rgba(214,170,90,.16)'; g.lineWidth = 2.5;
  const motif = (cx, cy) => { g.save(); g.translate(cx, cy);
    for (const sx of [-1, 1]) {
      g.beginPath(); g.moveTo(0, -95); g.bezierCurveTo(sx * 62, -72, sx * 72, -12, sx * 22, 8); g.bezierCurveTo(sx * 72, 30, sx * 56, 86, 0, 98); g.stroke();
      g.beginPath(); g.moveTo(0, -42); g.bezierCurveTo(sx * 32, -32, sx * 32, 10, 0, 22); g.fill(); g.stroke();
      g.beginPath(); g.arc(sx * 46, -56, 8, 0, 7); g.stroke(); g.beginPath(); g.arc(sx * 43, 62, 8, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(sx * 10, 40); g.quadraticCurveTo(sx * 40, 50, sx * 20, 78); g.stroke(); }
    g.beginPath(); g.moveTo(0, -112); g.lineTo(11, -97); g.lineTo(0, -82); g.lineTo(-11, -97); g.closePath(); g.fill(); g.stroke();
    g.restore(); };
  motif(128, 128); motif(384, 384);
  g.fillStyle = 'rgba(214,170,90,.10)'; g.fillRect(0, 0, 3, h); g.fillRect(256, 0, 3, h);
}, [12, 2.4]);
const matWall = (TX.damask ? (() => { const m = new T.MeshPhysicalMaterial({ map: imgTex(TX.damask, { repeat: [30, 7] }), normalMap: imgTex(TX.damaskN, { repeat: [30, 7], linear: true }), normalScale: new T.Vector2(0.6, 0.6), roughness: 0.7, sheen: 0.7, sheenColor: new T.Color(0xd8b060), sheenRoughness: 0.45, envMapIntensity: 0.35 }); return m; })() : std({ map: wallpaper, roughness: 0.95, envMapIntensity: 0.15 }));
const parquet = canvasTex(1024, 1024, (g, w, h) => {
  const r = rng(31); const cw = 128, ph = 64; const tones = [[150, 98, 58], [132, 84, 48], [168, 112, 66], [120, 76, 44], [142, 92, 54]];
  for (let c = 0; c < w / cw; c++) { const dir = c % 2 ? 1 : -1; const x0 = c * cw;
    for (let y = -cw; y < h + cw; y += ph) { const b = tones[Math.floor(r() * tones.length)], v = 0.85 + r() * 0.3;
      g.fillStyle = `rgb(${b[0] * v | 0},${b[1] * v | 0},${b[2] * v | 0})`; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + cw, y + dir * cw * 0.5); g.lineTo(x0 + cw, y + dir * cw * 0.5 + ph); g.lineTo(x0, y + ph); g.closePath(); g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(40,20,8,.16)'; g.lineWidth = 1; for (let k = 0; k < 6; k++) { const off = 5 + k * 10 + r() * 4; g.beginPath(); g.moveTo(x0, y + off); g.bezierCurveTo(x0 + cw * .3, y + dir * cw * .15 + off + r() * 3, x0 + cw * .6, y + dir * cw * .3 + off - r() * 3, x0 + cw, y + dir * cw * 0.5 + off); g.stroke(); } g.restore();
      g.strokeStyle = 'rgba(22,10,4,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + cw, y + dir * cw * 0.5); g.stroke(); }
    g.fillStyle = 'rgba(22,10,4,.85)'; g.fillRect(x0 - 1, 0, 2, h); }
}, [9, 6]);
function marbleTex(base, vein, seed, rep) {
  return canvasTex(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(seed);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.05})`; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 40, 0, 7); g.fill(); }
    for (let k = 0; k < 16; k++) { let x = r() * w, y = r() * h, a = r() * Math.PI * 2; g.strokeStyle = vein; g.globalAlpha = 0.2 + r() * 0.5; g.lineWidth = 0.6 + r() * 2.4; g.beginPath(); g.moveTo(x, y); for (let st = 0; st < 70; st++) { a += (r() - .5) * 0.55; x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1; }, rep);
}
const mMarbleW = std({ map: marbleTex('#ece6db', '#8c8274', 51), roughness: 0.15, envMapIntensity: 1.0 });
const mMarbleB = std({ map: marbleTex('#18181b', '#cfc6b2', 52), roughness: 0.12, envMapIntensity: 1.2 });
const mVelvet = lam(0x7a0f1e, { roughness: 1 });
const matTop = lam(0x1a120c);
const mWain = woodMat(6, 0.5, 0x4a2c18, 0.45), mRail = lam(0xb38a3e, { metalness: 0.7, roughness: 0.35 });
const mDoor = woodMat(1, 1, 0x7a5030, 0.7), mBrass = lam(0xd2a24a, { metalness: 0.85, roughness: 0.3, envMapIntensity: 0.8 });
const mFrame = woodMat(1, 1, 0x5a3a1e, 0.55), mGoldF = lam(0xd0a040, { metalness: 0.9, roughness: 0.28, envMapIntensity: 0.9 });
const mIron = lam(0x1a1a1f, { metalness: 0.6, roughness: 0.5 }), mBulb = new T.MeshBasicMaterial({ color: 0xffd38a });

// ================= lighting =================
scene.add(new T.HemisphereLight(0xffe2b8, 0x24160e, 0.42));
const moonLight = new T.DirectionalLight(0x9db4ff, 0.9); moonLight.position.set(-12, 30, 40); moonLight.target.position.set(0, 0, 16);
moonLight.castShadow = true; moonLight.shadow.mapSize.set(1024, 1024); Object.assign(moonLight.shadow.camera, { left: -26, right: 26, top: 18, bottom: -18, near: 1, far: 90 }); moonLight.shadow.bias = -0.0008;
scene.add(moonLight); scene.add(moonLight.target);
function warmLight(x, y, z, i, d) { const l = new T.PointLight(0xffc27a, i, d || 0, 1.6); l.position.set(x, y, z); scene.add(l); return l; }
function spot(x, y, z, tx, ty, tz, i, angle, color) { const s = new T.SpotLight(color || 0xfff0d0, i, 14, angle || 0.6, 0.5, 1.4); s.position.set(x, y, z); s.target.position.set(tx, ty, tz); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0006; scene.add(s); scene.add(s.target); return s; }

// ================= building =================
const W = 36, DP = 24, H = 6; const X0 = -W / 2, X1 = W / 2, Z0 = -DP / 2, Z1 = DP / 2; const DOOR = 2.5, DOORH = 3.6;
const floor = new T.Mesh(new T.PlaneGeometry(W, DP), TX.parquet ? new T.MeshPhysicalMaterial({ color: 0xb98a5c, map: imgTex(TX.parquet, { repeat: [9, 6] }), bumpMap: imgTex(TX.parquetB, { repeat: [9, 6], linear: true }), bumpScale: 0.8, roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.4, envMapIntensity: 0.45 }) : std({ map: parquet, bumpMap: parquet, bumpScale: 0.5, roughness: 0.38, envMapIntensity: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grass = new T.Mesh(new T.PlaneGeometry(200, 200), std({ map: imgTex(TX.grass, { repeat: [50, 50] }), color: 0x4a5a4a, roughness: 1 })); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; grass.receiveShadow = true; scene.add(grass);
const plaza = new T.Mesh(new T.PlaneGeometry(90, 40), (() => { const m = brickMat(60, 26, 0x5d5a60); m.roughness = 0.55; m.envMapIntensity = 0.5; return m; })()); plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, -0.015, Z1 + 20); plaza.receiveShadow = true; scene.add(plaza);
const ceil = new T.Mesh(new T.PlaneGeometry(W, DP), lam(0x123a2d, { roughness: 0.9 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
const matBeam = woodMat(6, 0.3, 0x3a2214, 0.5);
let _gt = null; function mGoldTrim() { return _gt || (_gt = lam(0xc9a046, { metalness: 0.9, roughness: 0.3, envMapIntensity: 0.9 })); }
for (let x = X0 + 3; x < X1; x += 3) { shade(box(0.3, 0.36, DP, matBeam, x, H - 0.18, 0), false, false); shade(box(0.32, 0.025, DP, mGoldTrim(), x, H - 0.37, 0), false, false); }
for (let z = Z0 + 3; z < Z1; z += 3) { shade(box(W, 0.36, 0.3, matBeam, 0, H - 0.18, z), false, false); shade(box(W, 0.025, 0.32, mGoldTrim(), 0, H - 0.37, z), false, false); }
// BoxGeometry face order: +x, -x, +y, -y, +z, -z
function wall(w, h, d, x, y, z, inside, len) { const b = brickMat(len / 2.2, h / 2.2, 0xa08878); const mats = [b, b, matTop, matTop, b, b]; mats[inside] = matWall; return box(w, h, d, mats, x, y, z); }
wall(0.4, H, DP + 0.8, X0 - 0.2, H / 2, 0, 0, DP);
wall(0.4, H, DP + 0.8, X1 + 0.2, H / 2, 0, 1, DP);
wall(W + 0.8, H, 0.4, 0, H / 2, Z0 - 0.2, 4, W);
const sw = (W / 2 - DOOR) + 0.4;
wall(sw, H, 0.4, -(DOOR + sw / 2), H / 2, Z1 + 0.2, 5, sw);
wall(sw, H, 0.4, (DOOR + sw / 2), H / 2, Z1 + 0.2, 5, sw);
wall(DOOR * 2, H - DOORH, 0.4, 0, DOORH + (H - DOORH) / 2, Z1 + 0.2, 5, DOOR * 2);
box(W + 1.4, 0.5, DP + 1.4, lam(0x16100b), 0, H + 0.25, 0);
box(W + 1.2, 2.6, 0.5, brickMat(16, 1.2, 0xa08878), 0, H + 1.3, Z1 + 0.25);
box(W + 1.6, 0.25, 0.9, mDoor, 0, H + 2.65, Z1 + 0.3);
function boiserie(g, len) {
  box(len, 1.25, 0.05, mWain, 0, 0.625, 0, g); box(len, 0.16, 0.08, mMarbleB, 0, 0.08, 0.02, g); box(len, 0.06, 0.1, mGoldTrim(), 0, 1.27, 0.03, g);
  const n = Math.max(1, Math.round(len / 1.6)), pw = len / n;
  for (let i = 0; i < n; i++) { const x = -len / 2 + pw * (i + 0.5); box(pw - 0.28, 0.72, 0.03, mWain, x, 0.66, 0.035, g); box(pw - 0.22, 0.78, 0.012, mGoldTrim(), x, 0.66, 0.026, g); }
}
[[X0 + 0.03, 0, Math.PI / 2, DP], [X1 - 0.03, 0, -Math.PI / 2, DP], [0, Z0 + 0.03, 0, W]].forEach(([x, z, ry, len]) => {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  boiserie(g, len); box(len, 0.22, 0.16, mGoldTrim(), 0, H - 0.11, 0.06, g); box(len, 0.34, 0.07, mWain, 0, H - 0.4, 0.02, g);
});
[-1, 1].forEach(s => { const g = new T.Group(); g.position.set(s * (DOOR + sw / 2 - 0.2), 0, Z1 - 0.03); g.rotation.y = Math.PI; scene.add(g); boiserie(g, sw - 0.4); });
box(0.25, DOORH, 0.6, mDoor, -DOOR - 0.12, DOORH / 2, Z1 + 0.2); box(0.25, DOORH, 0.6, mDoor, DOOR + 0.12, DOORH / 2, Z1 + 0.2); box(DOOR * 2 + 0.5, 0.25, 0.6, mDoor, 0, DOORH + 0.12, Z1 + 0.2);
[-1, 1].forEach(s => { const g = new T.Group(); g.position.set(s * DOOR, 0, Z1 + 0.35); g.rotation.y = s * -1.9; scene.add(g); box(DOOR - 0.1, DOORH - 0.1, 0.08, mDoor, -s * (DOOR - 0.1) / 2, DOORH / 2, 0, g); sph(0.06, mBrass, -s * (DOOR - 0.4), 1.1, 0.08, g); });
// marble vestibule at the entrance
if (TX.marble) { const vm = new T.Mesh(new T.PlaneGeometry(6.8, 3.4), new T.MeshPhysicalMaterial({ map: imgTex(TX.marble, { repeat: [3.4, 1.7] }), normalMap: imgTex(TX.marbleN, { repeat: [3.4, 1.7], linear: true }), roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.8 })); vm.rotation.x = -Math.PI / 2; vm.position.set(0, 0.003, Z1 - 1.7); vm.receiveShadow = true; scene.add(vm); box(6.9, 0.012, 0.06, mGoldTrim(), 0, 0.006, Z1 - 3.42); }
// carpets
{ const t = canvasTex(256, 1024, (g, w, h) => { g.fillStyle = '#6e1a1f'; g.fillRect(0, 0, w, h); g.strokeStyle = COL.gold; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 3; g.strokeRect(30, 30, w - 60, h - 60); const r = rng(9); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${r() * .12})`; g.fillRect(r() * w, r() * h, 2, 2); } for (let y = 90; y < h - 60; y += 120) { g.fillStyle = 'rgba(217,165,74,.45)'; g.beginPath(); g.moveTo(w / 2, y - 26); g.lineTo(w / 2 + 26, y); g.lineTo(w / 2, y + 26); g.lineTo(w / 2 - 26, y); g.fill(); } });
  const c = new T.Mesh(new T.PlaneGeometry(2.6, 12.5), std({ map: t, roughness: 1 })); c.rotation.x = -Math.PI / 2; c.position.set(0, 0.006, 5.4); c.receiveShadow = true; scene.add(c);
  const rt = canvasTex(512, 512, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, '#3a2a5a'); gr.addColorStop(0.8, '#2a1d40'); gr.addColorStop(0.81, COL.gold); gr.addColorStop(0.86, COL.gold); gr.addColorStop(0.87, '#2a1d40'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const rug = new T.Mesh(new T.CircleGeometry(2.2, 48), std({ map: rt, transparent: true, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.007, -3.2); rug.receiveShadow = true; scene.add(rug); }

// facade sign
const texSign = canvasTex(2048, 300, (g, w, h) => {
  g.fillStyle = '#120c09'; roundRect(g, 4, 4, w - 8, h - 8, 30); g.fill(); g.lineWidth = 8; g.strokeStyle = COL.gold; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ffb347'; g.shadowBlur = 40; g.fillStyle = '#ffe2a6';
  g.font = `bold 150px ${SERIF}`; g.fillText('THE WORKSHOP', w / 2, h * 0.45);
  g.shadowBlur = 12; g.font = `italic 46px ${SERIF}`; g.fillStyle = COL.gold2; g.fillText('the outfit planner · open all night', w / 2, h * 0.83);
});
const sign = new T.Mesh(new T.PlaneGeometry(14, 2.05), basic(texSign)); sign.position.set(0, H + 1.3, Z1 + 0.52); scene.add(sign);
const signGlow = new T.PointLight(0xffb45a, 22, 14, 1.5); signGlow.position.set(0, H + 1.2, Z1 + 2.5); scene.add(signGlow);
const texWin = canvasTex(256, 320, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffcf7a'); gr.addColorStop(1, '#b8692a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(60,30,10,.55)'; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 38, h - 120 + (i % 2) * 20, 22, 120);
  g.strokeStyle = '#3a2412'; g.lineWidth = 14; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
});
const texABoard = canvasTex(400, 560, (g, w, h) => {
  g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a5a30'; g.lineWidth = 18; g.strokeRect(0, 0, w, h);
  g.fillStyle = '#f5f0e6'; g.textAlign = 'center'; g.font = `italic 46px ${SERIF}`; g.fillText('Tonight', w / 2, 90);
  g.font = `bold 52px ${SERIF}`; g.fillStyle = COL.gold2; g.fillText('The tailors', w / 2, 180); g.fillText('are working', w / 2, 240);
  g.fillStyle = '#f5f0e6'; g.font = `30px ${SERIF}`; ['Walk in.', 'Meet the team.', 'Find 5 golden', 'needles 🪡'].forEach((t, i) => g.fillText(t, w / 2, 330 + i * 46));
});
{ const g = new T.Group(); g.position.set(4.9, 0, Z1 + 3.0); g.rotation.y = -0.35; scene.add(g);
  const p = new T.Mesh(new T.PlaneGeometry(0.8, 1.12), basic(texABoard)); p.position.set(0, 0.62, 0.17); p.rotation.x = -0.28; g.add(p);
  const b = box(0.84, 1.16, 0.04, mDoor, 0, 0.6, 0.15, g); b.rotation.x = -0.28; const b2 = box(0.84, 1.16, 0.04, mDoor, 0, 0.6, -0.15, g); b2.rotation.x = 0.28; }

// sky
{ const tex = canvasTex(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#02030a'); gr.addColorStop(0.45, '#0b1030'); gr.addColorStop(0.55, '#1c1838'); gr.addColorStop(1, '#0a0a12'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  scene.add(new T.Mesh(new T.SphereGeometry(140, 32, 16), new T.MeshBasicMaterial({ map: tex, side: T.BackSide, fog: false, depthWrite: false })));
  const r = rng(99); const pos = []; for (let i = 0; i < 1400; i++) { const th = r() * Math.PI * 2, ph = Math.acos(r() * 0.95); pos.push(130 * Math.sin(ph) * Math.cos(th), 130 * Math.cos(ph), 130 * Math.sin(ph) * Math.sin(th)); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.55, fog: false })));
  const moon = new T.Mesh(new T.SphereGeometry(5, 48, 24), new T.MeshBasicMaterial({ map: TX.moon ? imgTex(TX.moon) : null, color: 0xfff4d6, fog: false })); moon.position.set(-22, 46, -70); moon.rotation.y = 1.2; scene.add(moon);
  const halo = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,200,.6)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }), fog: false, depthWrite: false, transparent: true }));
  halo.scale.set(36, 36, 1); halo.position.copy(moon.position); scene.add(halo); }
const glowTex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(0.3, 'rgba(255,190,90,.45)'); gr.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
function glow(x, y, z, s, color, parent) { const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: color || 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); sp.scale.set(s, s, 1); sp.position.set(x, y, z); (parent || scene).add(sp); return sp; }
// interior lights: brass & crystal chandeliers
const mCrystal = std({ color: 0xffffff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.6, envMapIntensity: 2.5 });
function chandelier(x, z, lit) {
  const g = new T.Group(); g.position.set(x, H, z); scene.add(g);
  cyl(0.012, 0.012, 1.0, mBrass, 0, -0.5, 0, g); sph(0.09, mBrass, 0, -1.0, 0, g);
  [[0.62, -1.35], [0.36, -1.15]].forEach(([rad, y]) => { const ring = new T.Mesh(new T.TorusGeometry(rad, 0.022, 8, 40), mBrass); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, cx = Math.cos(a) * 0.62, cz = Math.sin(a) * 0.62;
    cyl(0.03, 0.035, 0.1, mBrass, cx, -1.3, cz, g); cyl(0.014, 0.014, 0.1, lam(0xf5ecd8), cx, -1.2, cz, g);
    sph(0.02, mBulb, cx, -1.13, cz, g).castShadow = false; glow(cx, -1.12, cz, 0.32, 0xffc070, g);
    const d1 = new T.Mesh(new T.OctahedronGeometry(0.035), mCrystal); d1.scale.y = 1.8; d1.position.set(Math.cos(a + 0.39) * 0.62, -1.46, Math.sin(a + 0.39) * 0.62); g.add(d1);
    const d2 = new T.Mesh(new T.OctahedronGeometry(0.028), mCrystal); d2.scale.y = 1.8; d2.position.set(Math.cos(a) * 0.36, -1.26, Math.sin(a) * 0.36); g.add(d2); }
  const bot = new T.Mesh(new T.OctahedronGeometry(0.07), mCrystal); bot.scale.y = 2; bot.position.y = -1.62; g.add(bot);
  glow(0, -1.25, 0, 1.8, 0xffd59a, g); if (lit !== false) warmLight(x, H - 1.45, z, 13, 0);
}
[[-9, 6, 1], [-9, -5, 1], [9, 6, 1], [9, -5, 1], [0, 2, 0], [0, -7, 1]].forEach(([x, z, l]) => chandelier(x, z, !!l));

loadHDR();
// ================= interactives =================
const interactives = [];
function register(mesh, kind, data, dist) { mesh.userData.ia = { kind, data, dist: dist || 7 }; interactives.push(mesh); }
const obstacles = [];
function obst(x, z, hw, hd) { obstacles.push([x - hw, z - hd, x + hw, z + hd]); }

function frame(id, w, x, y, z, ry, title) {
  const f = D.frames[id]; if (!f) return;
  const h = w * 9 / 16; const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
  box(w + 0.22, h + 0.22, 0.07, mFrame, 0, 0, 0, g); box(w + 0.08, h + 0.08, 0.075, mGoldF, 0, 0, 0.004, g);
  const p = new T.Mesh(new T.PlaneGeometry(w, h), basic(imgTex(f.src))); p.position.z = 0.045; g.add(p);
  box(w * 0.4, 0.05, 0.1, mBrass, 0, h / 2 + 0.2, 0.08, g);
  register(p, 'frame', { src: f.src, caption: f.caption, title }, 9);
}
const RY = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 };
frame('slide01', 5.2, -10.2, 2.7, Z1 - 0.06, RY.S, 'The Workshop');
frame('slide16', 5.2, 10.2, 2.7, Z1 - 0.06, RY.S, 'Our motto');
[['slide02', 'The Narrative'], ['slide04', 'The Story · Part 1'], ['slide05', 'The Story · Part 2'], ['slide06', 'The Story · Part 3'], ['slide07', 'The Story · Part 4']].forEach(([id, t], i) => frame(id, 3.9, X0 + 0.06, 2.45, 8.6 - i * 4.3, RY.W, t));
frame('slide03', 4.6, -12.6, 2.6, Z0 + 0.06, RY.N, 'The tailors work for you');
frame('slide08', 4.6, 12.6, 2.6, Z0 + 0.06, RY.N, 'How the narrative keeps users coming back');
[['slide10', 'Anatomy of an NFT'], ['slide11', 'Traits & percentages'], ['slide12', 'What is rarity?'], ['slide13', 'The 4 tiers']].forEach(([id, t], i) => frame(id, 4.6, X1 - 0.06, 2.25, -8.4 + i * 5.6, RY.E, t));
[['slide09', 'Meet the Collection'], ['slide14', 'What each tier gives you'], ['slide15', 'From traits to tiers']].forEach(([id, t], i) => frame(id, 3.4, X1 - 0.06, 4.65, -6 + i * 6, RY.E, t));
function header(text, sub, w, x, y, z, ry) {
  const t = canvasTex(1024, 160, (g, cw, ch) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = COL.gold2; g.font = `64px ${SERIF}`; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillText(text, cw / 2, sub ? 58 : ch / 2); if (sub) { g.font = `italic 34px ${SERIF}`; g.fillStyle = COL.cream; g.fillText(sub, cw / 2, 122); } });
  const m = new T.Mesh(new T.PlaneGeometry(w, w * 160 / 1024), new T.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
}
header('The Story', 'from the 8 a.m. Doubt to the outfit ready before you are', 9, X0 + 0.07, 4.55, 2.15, RY.W);
{ const r = rng(21); const cols = [0xe8dcc0, 0x2a9d8f, 0x3d7dd8, 0x9b5cf0, 0xd04545, 0xe6b33a];
  [-10.2, 10.2].forEach(cx => { const g = new T.Group(); g.position.set(cx, 4.85, Z1 - 0.2); scene.add(g); box(4.6, 0.08, 0.32, mWain, 0, 0, 0, g);
    for (let i = 0; i < 14; i++) { const c = cols[Math.floor(r() * cols.length)]; const hh = 0.25 + r() * 0.3; cyl(0.1, 0.1, hh, lam(c, { roughness: 0.6 }), -2.1 + i * 0.32, 0.04 + hh / 2, -0.02, g, 12); cyl(0.12, 0.12, 0.03, woodMat(1, 1, 0xe8d9b5), -2.1 + i * 0.32, 0.05, -0.02, g, 12); } }); }

// product avenue
function panelTex(p) {
  return canvasTex(768, 1024, (g, w, h) => {
    g.fillStyle = COL.brown; g.fillRect(0, 0, w, h);
    const r = rng(p.id.length * 13); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(80,55,38,${r() * .08})`; g.beginPath(); g.arc(r() * w, r() * h, 6 + r() * 30, 0, 7); g.fill(); }
    g.strokeStyle = COL.gold; g.lineWidth = 6; roundRect(g, 18, 18, w - 36, h - 36, 18); g.stroke();
    g.fillStyle = COL.gold; g.font = `26px ${SERIF}`; g.textAlign = 'left'; g.fillText((p.kicker || '').toUpperCase(), 56, 92);
    g.fillStyle = COL.cream; g.font = `58px ${SERIF}`; let y = 170; wrap(g, p.title || '', w - 112).forEach(l => { g.fillText(l, 56, y); y += 66; });
    g.fillStyle = COL.gold; g.fillRect(56, y - 24, 90, 4); y += 34; g.font = `31px ${SERIF}`;
    (p.bullets || []).forEach(b => { g.fillStyle = COL.red; g.beginPath(); g.arc(70, y - 10, 8, 0, 7); g.fill(); g.fillStyle = COL.cream; wrap(g, b, w - 160).forEach(l => { g.fillText(l, 96, y); y += 40; }); y += 16; });
    if (p.footer) { const fh = 150; g.fillStyle = COL.paper; roundRect(g, 46, h - fh - 46, w - 92, fh, 10); g.fill(); g.fillStyle = COL.red; g.beginPath(); g.arc(w / 2, h - fh - 46 + 18, 9, 0, 7); g.fill();
      g.fillStyle = COL.ink; g.font = `italic 32px ${SERIF}`; g.textAlign = 'center'; const ls = wrap(g, p.footer, w - 150); ls.forEach((l, i) => g.fillText(l, w / 2, h - fh - 46 + 72 + i * 40 - (ls.length - 1) * 16)); }
  });
}
const panelSlots = [[-4.2, 7, RY.W], [4.2, 7, RY.E], [-4.2, 3, RY.W], [4.2, 3, RY.E], [-4.2, -1, RY.W], [4.2, -1, RY.E]];
D.panels.forEach((p, i) => {
  const s = panelSlots[i]; if (!s) return; const g = new T.Group(); g.position.set(s[0], 0, s[1]); g.rotation.y = s[2]; scene.add(g);
  box(2.3, 3.05, 0.1, mDoor, 0, 1.95, -0.02, g); cyl(0.045, 0.045, 3.5, mBrass, -1.2, 1.75, -0.02, g); cyl(0.045, 0.045, 3.5, mBrass, 1.2, 1.75, -0.02, g); sph(0.07, mBrass, -1.2, 3.52, -0.02, g); sph(0.07, mBrass, 1.2, 3.52, -0.02, g);
  cyl(0.22, 0.26, 0.06, mMarbleB, -1.2, 0.03, 0, g); cyl(0.22, 0.26, 0.06, mMarbleB, 1.2, 0.03, 0, g);
  const m = new T.Mesh(new T.PlaneGeometry(2.1, 2.8), basic(panelTex(p))); m.position.set(0, 1.95, 0.04); g.add(m);
  sph(0.07, mBulb, 0, 3.6, 0.25, g); glow(0, 3.6, 0.25, 0.8, null, g);
  register(m, 'panel', p, 7); obst(s[0], s[1], 0.25, 1.3);
});
header('Welcome to the Workshop', 'the product avenue', 6, 0, 4.6, 5, 0);

// team wall
function portraitTex(t, i) {
  const tex = canvasTex(512, 660, () => {});
  const draw = (img) => {
    const g = tex.userData.ctx, w = 512, h = 660, ph = 520; g.fillStyle = COL.brown2; g.fillRect(0, 0, w, h);
    if (img) { const s = Math.max(w / img.width, ph / img.height); const iw = img.width * s, ih = img.height * s; g.drawImage(img, (w - iw) / 2, (ph - ih) / 2, iw, ih); }
    else {
      const hues = ['#3d5a6c', '#6c4a3d', '#4a6c3d', '#5a3d6c']; const gr = g.createLinearGradient(0, 0, 0, ph); gr.addColorStop(0, hues[i % 4]); gr.addColorStop(1, COL.brown); g.fillStyle = gr; g.fillRect(0, 0, w, ph);
      g.fillStyle = 'rgba(241,230,207,.16)'; g.beginPath(); g.arc(w / 2, 220, 95, 0, 7); g.fill(); g.beginPath(); g.ellipse(w / 2, 520, 190, 170, 0, Math.PI, 0); g.fill();
      g.fillStyle = COL.cream; g.font = `bold 120px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initials(t.name), w / 2, 225);
      g.font = `italic 24px ${SERIF}`; g.fillStyle = COL.gold2; g.fillText('photo coming soon', w / 2, 360);
    }
    g.fillStyle = COL.paper; g.fillRect(0, ph, w, h - ph); g.fillStyle = COL.red; g.beginPath(); g.arc(w / 2, ph + 14, 8, 0, 7); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = COL.ink; let fs = 38; g.font = `${fs}px ${SERIF}`;
    while (g.measureText(t.name).width > w - 40 && fs > 22) { fs -= 2; g.font = `${fs}px ${SERIF}`; }
    g.fillText(t.name, w / 2, ph + 72); g.font = `italic 26px ${SERIF}`; g.fillStyle = '#7a5520'; g.fillText(t.role || '', w / 2, ph + 112);
    tex.needsUpdate = true;
  };
  draw(null); if (t.photo) { const im = new Image(); im.onload = () => draw(im); im.src = t.photo; }
  return tex;
}
header('Meet the Team', 'the people behind the tailors', 8, 0, 4.85, Z0 + 0.07, RY.N);
D.team.forEach((t, i) => {
  const n = D.team.length; const x = (i - (n - 1) / 2) * 2.7; const g = new T.Group(); g.position.set(x, 2.35, Z0 + 0.06); scene.add(g);
  box(2.15, 2.7, 0.07, mFrame, 0, 0, 0, g); box(2.03, 2.58, 0.075, mGoldF, 0, 0, 0.004, g);
  const tex = portraitTex(t, i); const m = new T.Mesh(new T.PlaneGeometry(1.95, 2.5), basic(tex)); m.position.z = 0.045; g.add(m);
  box(0.8, 0.05, 0.1, mBrass, 0, 1.55, 0.08, g); register(m, 'team', { t, tex }, 9);
});

// workbench corner
{ const g = new T.Group(); g.position.set(-10, 0, 5.2); scene.add(g);
  box(4.2, 0.12, 1.6, woodMat(2, 1, 0xb07a48, 0.6), 0, 0.95, 0, g); [[-1.95, -0.65], [1.95, -0.65], [-1.95, 0.65], [1.95, 0.65]].forEach(([x, z]) => box(0.12, 0.95, 0.12, mDoor, x, 0.47, z, g));
  [0x2c4a7a, 0xa33a3a, 0xd9b26a, 0x2f6b4f, 0x6d4a8a].forEach((c, i) => { const m = cyl(0.13, 0.13, 1.3, lam(c, { roughness: 0.95 }), -1.5 + i * 0.32, 1.14, -0.2, g, 16); m.rotation.x = Math.PI / 2; });
  const blk = lam(0x1b1b1b, { metalness: 0.3, roughness: 0.4 }); box(0.7, 0.2, 0.35, blk, 1.0, 1.11, 0.1, g); box(0.18, 0.45, 0.3, blk, 1.27, 1.42, 0.1, g); box(0.62, 0.16, 0.26, blk, 0.98, 1.6, 0.1, g); box(0.06, 0.25, 0.06, mBrass, 0.72, 1.4, 0.1, g);
  box(0.6, 0.01, 0.9, lam(0xe8dcc0), -0.3, 1.02, 0.3, g);
  [[3.0, 0.3, 0x2c4a7a]].forEach(([x, z, c]) => { cyl(0.03, 0.03, 1.0, mIron, x, 0.5, z, g); cyl(0.25, 0.25, 0.03, mIron, x, 0.02, z, g); cyl(0.2, 0.16, 0.6, lam(0xd9c7a8), x, 1.3, z, g); const sk = new T.Mesh(new T.ConeGeometry(0.42, 0.8, 20, 1, true), lam(c, { side: T.DoubleSide, roughness: 0.95 })); sk.position.set(x, 0.85, z); shade(sk, true); g.add(sk); cyl(0.17, 0.2, 0.45, lam(c), x, 1.28, z, g); });
  obst(-10, 5.2, 2.2, 0.9); obst(-13, 5.6, 0.4, 0.4); obst(-7, 5.5, 0.4, 0.4); }
header('The tailors’ bench', 'where the 8 a.m. Doubt is defeated', 4.2, -10, 2.5, 6.05, 0);

// ================= realistic fabrics, mannequins & garments =================
// Fabrics: procedural weave normal maps + physical "sheen" (the soft rim light real cloth has).
const _fabN = {};
function fabricNormal(kind) {
  if (_fabN[kind]) return _fabN[kind];
  const N = 256, h = new Float32Array(N * N), r = rng(kind.length * 97 + 7), P2 = Math.PI * 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    switch (kind) {
      case 'twill': v = Math.sin((x + y) * P2 / 8) * 0.5 + Math.sin(x * P2 / 4) * 0.12; break;
      case 'herring': { const band = Math.floor(x / 32) % 2; v = Math.sin((band ? x - y : x + y) * P2 / 8) * 0.55; break; }
      case 'satin': v = Math.sin(y * P2 / 64) * 0.06 + Math.sin((x * 0.15 + y) * P2 / 128) * 0.05; break;
      case 'knit': { const cx = x % 16, cy = y % 16; v = Math.abs(cx - 8) / 8 * 0.55 + Math.sin((cy + Math.abs(cx - 8)) * P2 / 16) * 0.45; break; }
      case 'rib': v = Math.sin(x * P2 / 8) * 0.9; break;
      case 'jersey': v = Math.sin(x * P2 / 4) * 0.28 + Math.sin(y * P2 / 4) * 0.18; break;
      case 'poplin': v = (Math.sin(x * P2 / 4) + Math.sin(y * P2 / 4)) * 0.22; break;
      case 'denim': v = Math.sin((x * 2 + y) * P2 / 8) * 0.6; break;
      case 'mesh': { const cx = x % 12, cy = y % 12; v = (Math.hypot(cx - 6, cy - 6) < 3.2) ? -0.8 : 0.3; break; }
      default: v = 0;
    }
    v += (r() - 0.5) * (kind === 'fleece' ? 1.4 : kind === 'leather' ? 0.35 : 0.14);
    h[y * N + x] = v;
  }
  if (kind === 'fleece' || kind === 'leather') { const t = Float32Array.from(h); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += t[((y + dy + N) % N) * N + ((x + dx + N) % N)]; h[y * N + x] = s / 9; } }
  const c = document.createElement('canvas'); c.width = c.height = N; const ctx = c.getContext('2d'); const img = ctx.createImageData(N, N); const k = 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const l = h[y * N + (x - 1 + N) % N], rr = h[y * N + (x + 1) % N], u = h[((y - 1 + N) % N) * N + x], d = h[((y + 1) % N) * N + x];
    const nx = (l - rr) * k, ny = (d - u) * k, nz = 1, L = Math.hypot(nx, ny, nz), i = (y * N + x) * 4;
    img.data[i] = (nx / L * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / L * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / L * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; t.anisotropy = MAXANISO;
  return (_fabN[kind] = t);
}
const FAB = {
  twill: { rough: 0.72, rep: [14, 14], ns: 0.45, sheen: 0.5 }, herring: { rough: 0.8, rep: [10, 10], ns: 0.55, sheen: 0.6 },
  satin: { rough: 0.22, rep: [2, 6], ns: 0.12, sheen: 1, sheenRough: 0.25 }, knit: { rough: 0.95, rep: [16, 16], ns: 0.7, sheen: 0.7, sheenRough: 0.8 },
  rib: { rough: 0.95, rep: [24, 2], ns: 0.8, sheen: 0.6 }, jersey: { rough: 0.85, rep: [22, 22], ns: 0.3, sheen: 0.55 },
  poplin: { rough: 0.62, rep: [26, 26], ns: 0.18, sheen: 0.35 }, denim: { rough: 0.9, rep: [14, 14], ns: 0.6, sheen: 0.3 },
  fleece: { rough: 1, rep: [6, 6], ns: 0.6, sheen: 1, sheenRough: 0.9 }, leather: { rough: 0.32, rep: [4, 4], ns: 0.25, clear: 0.7 },
  patent: { rough: 0.12, rep: [4, 4], ns: 0.05, clear: 1 }, mesh: { rough: 0.6, rep: [20, 20], ns: 0.5, sheen: 0.4 },
};
const _patterns = {};
function pattern(kind) {
  if (_patterns[kind]) return _patterns[kind];
  const t = canvasTex(256, 256, (g, w, h) => {
    const r = rng(kind.length * 13);
    if (kind === 'pinstripe') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(210,215,230,.9)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h); }
    if (kind === 'pyjama') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fc3e8'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 12, h); g.fillStyle = '#3a6ea5'; for (let x = 0; x < w; x += 32) g.fillRect(x + 14, 0, 2, h); }
    if (kind === 'denim') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 200 + r() * 55; g.fillStyle = `rgba(${v},${v},${v},${0.5 + r() * 0.5})`; const x = r() * w, y = r() * h; g.fillRect(x, y, 2, 1); } g.fillStyle = 'rgba(255,255,255,.18)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); }
    if (kind === 'heather') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 14000; i++) { const v = 170 + r() * 85; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w, r() * h, 2, 1); } }
    if (kind === 'pleats') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#e6e6e6'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#dcdcdc'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); } }
  }, null);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return (_patterns[kind] = t);
}
const _fabMats = {};
function fabricMat(color, kind, o) {
  o = o || {}; const key = [color, kind, o.pattern || '', (o.rep || '').toString(), o.side || ''].join('|');
  if (_fabMats[key]) return _fabMats[key];
  const f = FAB[kind] || FAB.jersey; const rep = o.rep || f.rep;
  const n = fabricNormal(kind === 'patent' ? 'leather' : kind).clone(); n.repeat.set(rep[0], rep[1]); n.needsUpdate = true;
  const col = new T.Color(color);
  const m = new T.MeshPhysicalMaterial({ color: col, roughness: f.rough, normalMap: n, normalScale: new T.Vector2(f.ns, f.ns), sheen: f.sheen || 0, sheenRoughness: f.sheenRough || 0.55,
    sheenColor: col.clone().lerp(new T.Color(0xffffff), 0.4), clearcoat: f.clear || 0, clearcoatRoughness: 0.3, side: o.side === 'front' ? T.FrontSide : T.DoubleSide, envMapIntensity: 0.6 });
  if (o.pattern) { const p = pattern(o.pattern).clone(); p.repeat.set(o.prep ? o.prep[0] : 6, o.prep ? o.prep[1] : 6); p.needsUpdate = true; m.map = p; }
  return (_fabMats[key] = m);
}

// Surfaces: a (u, t) grid -> smooth mesh (u around the body, t upwards)
function surf(radial, hs, fn) {
  const geo = new T.BufferGeometry(), pos = [], uv = [], idx = [];
  for (let j = 0; j <= hs; j++) { const t = j / hs; for (let i = 0; i <= radial; i++) { const u = i / radial, v = fn(u, t); pos.push(v[0], v[1], v[2]); uv.push(u, t); } }
  for (let j = 0; j < hs; j++) for (let i = 0; i < radial; i++) { const a = j * (radial + 1) + i, b = a + 1, c = a + radial + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  geo.setIndex(idx); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  return geo;
}
function prof(table) { return (y) => { if (y <= table[0][0]) return table[0][1]; for (let i = 1; i < table.length; i++) { if (y <= table[i][0]) { const [y0, r0] = table[i - 1], [y1, r1] = table[i]; let k = (y - y0) / (y1 - y0); k = k * k * (3 - 2 * k); return r0 + (r1 - r0) * k; } } return table[table.length - 1][1]; }; }
const BODY = {
  m: { torso: prof([[0.78, 0.15], [0.9, 0.16], [1.0, 0.142], [1.08, 0.134], [1.18, 0.15], [1.28, 0.168], [1.38, 0.18], [1.44, 0.172], [1.49, 0.112], [1.52, 0.058], [1.62, 0.052]]), hipX: 0.085, shX: 0.19 },
  f: { torso: prof([[0.78, 0.158], [0.9, 0.172], [1.0, 0.148], [1.08, 0.118], [1.18, 0.138], [1.27, 0.162], [1.34, 0.158], [1.42, 0.15], [1.48, 0.1], [1.51, 0.052], [1.62, 0.046]]), hipX: 0.088, shX: 0.172 },
};
const LEG = prof([[0, 0.088], [0.15, 0.08], [0.45, 0.057], [0.52, 0.054], [0.62, 0.06], [0.86, 0.041], [1, 0.034]]);
const ARM = prof([[0, 0.05], [0.12, 0.046], [0.46, 0.036], [0.52, 0.034], [0.9, 0.029], [1, 0.027]]);
const LEGLEN = 0.8, ARMLEN = 0.6, HIPY = 0.88, SHY = 1.41;
function torsoGeo(rFn, y0, y1, o) {
  o = o || {}; const zs = o.zs != null ? o.zs : 0.66;
  return surf(o.radial || 56, o.hs || 28, (u, t) => { const Y = y0 + t * (y1 - y0); let th; if (o.th) th = o.th(u, t, Y); else { const g = o.gap ? o.gap(t, Y) : 0; th = g + u * (Math.PI * 2 - 2 * g); }
    let r = rFn(Y, t, th); if (o.fold) r *= o.fold(th, t, Y); return [Math.sin(th) * r, Y, Math.cos(th) * r * zs]; });
}
function limbGeo(rFn, len, o) {
  o = o || {}; const a = o.from || 0, b = o.to != null ? o.to : 1, off = o.off || 0;
  return surf(o.radial || 28, o.hs || 18, (u, t) => { const s = b - (b - a) * t, Y = -s * len, th = u * Math.PI * 2; let r = rFn(s) + off + (o.extra ? o.extra(s) : 0); if (o.fold) r *= o.fold(th, s); return [Math.sin(th) * r, Y, Math.cos(th) * r * (o.zs || 1)]; });
}
function addM(parent, geo, mat) { const m = new T.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
const offR = (P, d, extra) => (Y, t, th) => P.torso(Y) + d + (extra ? extra(Y, t, th) : 0);
function sleeves(rig, mat, from, to, off, extra, fold) { [rig.armL, rig.armR].forEach(a => addM(a, limbGeo(ARM, ARMLEN, { from, to, off, extra, fold, radial: rig.lod ? 18 : 28, hs: rig.lod ? 10 : 16 }), mat)); }
function pantLegs(rig, mat, from, to, off, extra, fold) { [rig.legL, rig.legR].forEach(l => addM(l, limbGeo(LEG, LEGLEN, { from, to, off, extra, fold, radial: rig.lod ? 18 : 28, hs: rig.lod ? 12 : 20 }), mat)); }
function seat(rig, mat, y0, y1, off) { addM(rig.root, torsoGeo(offR(rig.P, off), y0, y1, { hs: 8, radial: rig.lod ? 28 : 48 }), mat); }
function shoes(rig, mat, sole, heel) {
  [rig.legL, rig.legR].forEach(l => { const s = new T.Mesh(new T.SphereGeometry(1, 24, 14), mat); s.scale.set(0.05, heel ? 0.035 : 0.042, 0.13); s.position.set(0, -LEGLEN - (heel ? 0.0 : 0.025), 0.055); s.castShadow = true; l.add(s);
    if (sole) { const so = new T.Mesh(new T.CylinderGeometry(1, 1, 0.02, 20), sole); so.scale.set(0.05, 1, 0.13); so.position.set(0, -LEGLEN - 0.058, 0.055); l.add(so); }
    if (heel) { const hl = cyl(0.008, 0.012, 0.07, heel, 0, -LEGLEN - 0.05, -0.04, l); } });
}
// a strip that hugs the front of the torso (ties, plackets, prints)
function frontStrip(P, yTop, yBot, wTop, wBot, dz, mat, parent, xOff) {
  const g = new T.PlaneGeometry(1, 1, 1, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, Y = yBot + t * (yTop - yBot), w = wBot + t * (wTop - wBot), x = p.getX(i) * w + (xOff || 0); p.setXYZ(i, x, Y, P.torso(Y) * 0.66 * Math.cos(x / P.torso(Y)) + dz); }
  g.computeVertexNormals(); return addM(parent, g, mat);
}
const mGlossMannequin = new T.MeshPhysicalMaterial({ color: 0xece6dc, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.9 });
function bodyRig(female, skinMat, lod) {
  const root = new T.Group(), P = female ? BODY.f : BODY.m, m = skinMat || mGlossMannequin, rq = lod ? 32 : 64;
  addM(root, torsoGeo(P.torso, 0.78, 1.62, { radial: rq, hs: lod ? 22 : 40 }), m);
  const pel = new T.Mesh(new T.SphereGeometry(1, 24, 12), m); pel.scale.set(P.torso(0.86) * 0.97, 0.08, P.torso(0.86) * 0.63); pel.position.y = 0.8; root.add(pel);
  const legs = [], arms = [];
  [-1, 1].forEach(sd => { const lg = new T.Group(); lg.position.set(sd * P.hipX, HIPY, 0); root.add(lg); addM(lg, limbGeo(LEG, LEGLEN, { radial: lod ? 18 : 32, hs: lod ? 12 : 24 }), m);
    const foot = new T.Mesh(new T.SphereGeometry(1, 20, 12), m); foot.scale.set(0.04, 0.032, 0.105); foot.position.set(0, -LEGLEN - 0.03, 0.045); foot.castShadow = true; lg.add(foot); legs.push(lg); });
  [-1, 1].forEach(sd => { const ag = new T.Group(); ag.position.set(sd * P.shX, SHY, 0); ag.rotation.z = sd * 0.1; root.add(ag); addM(ag, limbGeo(ARM, ARMLEN, { radial: lod ? 16 : 28, hs: lod ? 10 : 20 }), m);
    const hand = new T.Mesh(new T.SphereGeometry(1, 16, 12), m); hand.scale.set(0.026, 0.058, 0.04); hand.position.set(0, -ARMLEN - 0.05, 0.005); hand.castShadow = true; ag.add(hand);
    const sh = new T.Mesh(new T.SphereGeometry(0.052, 20, 14), m); ag.add(sh); arms.push(ag); });
  return { root, female, P, lod, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1] };
}
function mannequinHead(rig, m) { const head = new T.Mesh(new T.SphereGeometry(0.105, 32, 24), m || mGlossMannequin); head.scale.set(0.88, 1.12, 0.95); head.position.set(0, 1.735, 0.01); head.castShadow = true; rig.root.add(head); return head; }

// ---- garment pieces ----
const mBtnHorn = lam(0x2a1d14, { roughness: 0.25 }), mBtnPearl = std({ color: 0xf5f0e6, roughness: 0.15, metalness: 0.1, envMapIntensity: 1 });
function shirt(rig, mat, o) { o = o || {}; const P = rig.P;
  addM(rig.root, torsoGeo(offR(P, 0.008), o.y0 || 0.86, 1.53, { hs: 24, radial: rig.lod ? 32 : 56 }), mat);
  const col = new T.Mesh(new T.TorusGeometry(P.torso(1.53) + 0.012, 0.016, 8, 28), mat); col.rotation.x = Math.PI / 2; col.scale.y = 0.7; col.position.y = 1.535; rig.root.add(col);
  if (o.placket !== false) { frontStrip(P, 1.5, o.y0 || 0.9, 0.022, 0.022, 0.011, mat, rig.root); for (let y = 1.42; y > (o.y0 || 0.9) + 0.04; y -= 0.09) sph(0.006, mBtnPearl, 0, y, P.torso(y) * 0.66 + 0.014, rig.root); }
  if (o.sleeves !== false) { sleeves(rig, mat, 0, 0.95, 0.008); [rig.armL, rig.armR].forEach(a => addM(a, limbGeo(ARM, ARMLEN, { from: 0.88, to: 0.97, off: 0.014, radial: 20, hs: 3 }), mat)); }
}
function trousers(rig, mat, o) { o = o || {}; const P = rig.P, loose = o.loose || 0.02;
  seat(rig, mat, 0.76, o.top || 1.04, loose);
  pantLegs(rig, mat, 0, o.len || 1.0, loose, (s) => (o.flare || 0.006) * s + (o.wide || 0), o.fold);
  if (o.belt !== false) { addM(rig.root, torsoGeo(offR(P, loose + 0.006), (o.top || 1.04) - 0.04, (o.top || 1.04), { hs: 2, radial: rig.lod ? 28 : 48 }), o.belt || fabricMat(0x1a120c, 'leather')); box(0.04, 0.03, 0.01, lam(0xc9a046, { metalness: 0.9, roughness: 0.3 }), 0, (o.top || 1.04) - 0.02, P.torso(1.02) * 0.66 + loose + 0.012, rig.root); }
}
function jacket(rig, mat, o) { o = o || {}; const P = rig.P, y0 = o.y0 || 0.74, y1 = 1.47, open = o.openY || 1.05;
  const rJ = (Y) => P.torso(Math.max(Y, 0.8)) + 0.022 + (Y < 0.98 ? (0.98 - Y) * (o.flare != null ? o.flare : 0.12) : 0) + (Y > 1.37 ? (Y - 1.37) * 0.3 : 0);
  const gap = (t) => 0.06 + t * t * 0.62;
  addM(rig.root, torsoGeo(rJ, y0, open, { hs: 14, radial: rig.lod ? 32 : 56 }), mat);
  addM(rig.root, torsoGeo(rJ, open, y1, { gap: (t) => gap(t), hs: 20, radial: rig.lod ? 32 : 56 }), mat);
  const lap = o.lapel || mat;
  [1, -1].forEach(sd => addM(rig.root, torsoGeo((Y) => rJ(Y) + 0.007, open, y1 - 0.01, { th: (u, t) => { const g = gap(t), w = 0.16 + t * 0.24; return sd > 0 ? g + u * w : -(g + (1 - u) * w); }, radial: 6, hs: 16 }), lap));
  addM(rig.root, torsoGeo((Y) => P.torso(Y) + 0.03, 1.46, 1.56, { gap: () => 1.0, hs: 4, radial: 24 }), mat);
  (o.buttons || [0.98, 0.89]).forEach(y => sph(0.013, o.btn || mBtnHorn, 0, y, rJ(y) * 0.66 + 0.005, rig.root));
  if (o.pockets !== false) [-1, 1].forEach(sd => { const y = 0.88, th = sd * 0.95, r = rJ(y) + 0.003; const p = box(0.12, 0.028, 0.006, mat, Math.sin(th) * r, y, Math.cos(th) * r * 0.66, rig.root); p.rotation.y = th; });
  if (o.square) { const sq = new T.Mesh(new T.ConeGeometry(0.025, 0.04, 3), o.square); const th = -0.75, y = 1.3, r = rJ(y) + 0.008; sq.position.set(Math.sin(th) * r, y + 0.015, Math.cos(th) * r * 0.66); sq.rotation.z = Math.PI; rig.root.add(sq); }
  sleeves(rig, mat, 0, 0.92, 0.018, (s) => (s < 0.12 ? (0.12 - s) * 0.12 : 0));
}
function bowTie(rig, mat, y) { const P = rig.P, z = P.torso(y) * 0.66 + 0.035; [-1, 1].forEach(sd => { const b = new T.Mesh(new T.ConeGeometry(0.028, 0.06, 4), mat); b.position.set(sd * 0.03, y, z); b.rotation.z = sd * Math.PI / 2; b.scale.z = 0.5; rig.root.add(b); }); sph(0.013, mat, 0, y, z + 0.004, rig.root); }
function tie(rig, mat) { frontStrip(rig.P, 1.5, 1.08, 0.03, 0.075, 0.016, mat, rig.root); }

const OUTFITS = {
  suit: { build(rig) { const wool = fabricMat(0x1e2a44, 'twill', { pattern: 'pinstripe', prep: [10, 4] });
    shirt(rig, fabricMat(0xf6f3ee, 'poplin')); tie(rig, fabricMat(0x8a1a2a, 'satin', { rep: [3, 8] }));
    trousers(rig, wool, { loose: 0.022 }); jacket(rig, wool, { square: fabricMat(0xf6f3ee, 'satin') }); shoes(rig, fabricMat(0x2a160c, 'leather'), lam(0x120a06)); } },
  tuxedo: { build(rig) { const wool = fabricMat(0x0d0d10, 'twill'), satinB = fabricMat(0x111114, 'satin', { rep: [2, 8] });
    shirt(rig, fabricMat(0xffffff, 'poplin', { pattern: 'pleats', prep: [8, 1] })); bowTie(rig, satinB, 1.49);
    trousers(rig, wool, { loose: 0.02, belt: satinB }); jacket(rig, wool, { lapel: satinB, buttons: [0.96], btn: satinB, pockets: false, square: fabricMat(0xffffff, 'satin') });
    shoes(rig, fabricMat(0x050505, 'patent'), lam(0x050505)); } },
  dress: { female: true, build(rig) { const P = rig.P, satin = fabricMat(0xc2185b, 'satin', { rep: [3, 10] });
    addM(rig.root, torsoGeo(offR(P, 0.006), 1.02, 1.36, { hs: 18 }), satin);
    addM(rig.root, torsoGeo((Y) => 0.13 + Math.pow((1.05 - Y) / 0.5, 1.4) * 0.3, 0.5, 1.05, { hs: 30, radial: 96, zs: 0.82, fold: (th, t) => 1 + Math.pow(1 - t, 1.6) * (0.07 * Math.sin(th * 14) + 0.025 * Math.sin(th * 31 + 1.3)) }), satin);
    addM(rig.root, torsoGeo(offR(P, 0.012), 1.03, 1.08, { hs: 3 }), fabricMat(0x7a0f3a, 'satin'));
    const bow = new T.Mesh(new T.TorusGeometry(0.035, 0.014, 8, 16), fabricMat(0x7a0f3a, 'satin')); bow.position.set(0, 1.06, -P.torso(1.06) * 0.66 - 0.02); bow.scale.set(1.6, 1, 0.6); rig.root.add(bow);
    [-1, 1].forEach(sd => { const cv = new T.QuadraticBezierCurve3(new T.Vector3(sd * 0.07, 1.35, P.torso(1.35) * 0.62), new T.Vector3(sd * 0.11, 1.52, 0), new T.Vector3(sd * 0.07, 1.35, -P.torso(1.35) * 0.62)); addM(rig.root, new T.TubeGeometry(cv, 16, 0.005, 6, false), satin); });
    shoes(rig, fabricMat(0xc2185b, 'patent'), null, lam(0xc2185b, { roughness: 0.2 })); } },
  hoodie: { build(rig) { const P = rig.P, knit = fabricMat(0x8c8f96, 'knit', { pattern: 'heather', prep: [5, 5] }), rib = fabricMat(0x8c8f96, 'rib', { pattern: 'heather', prep: [5, 2] });
    addM(rig.root, torsoGeo(offR(P, 0.032, (Y) => (Y > 1.36 ? (Y - 1.36) * 0.2 : 0)), 0.84, 1.52, { hs: 26 }), knit);
    addM(rig.root, torsoGeo(offR(P, 0.03), 0.79, 0.85, { hs: 3 }), rib);
    addM(rig.root, torsoGeo(offR(P, 0.04), 0.87, 1.04, { th: (u) => -0.72 + u * 1.44, radial: 20, hs: 8 }), knit);
    const hood = new T.Mesh(new T.SphereGeometry(0.15, 28, 16, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.62), knit); hood.position.set(0, 1.52, -0.07); hood.rotation.set(-1.25, Math.PI, 0); hood.scale.set(1.05, 1, 0.8); hood.castShadow = true; rig.root.add(hood);
    [-1, 1].forEach(sd => { const c = cyl(0.004, 0.004, 0.24, lam(0xf2f2f2), sd * 0.045, 1.38, P.torso(1.38) * 0.66 + 0.04, rig.root); sph(0.008, lam(0xc9c9c9, { metalness: 0.8 }), sd * 0.045, 1.26, P.torso(1.26) * 0.66 + 0.04, rig.root); });
    sleeves(rig, knit, 0, 0.88, 0.026, (s) => s * 0.008); [rig.armL, rig.armR].forEach(a => addM(a, limbGeo(ARM, ARMLEN, { from: 0.86, to: 0.96, off: 0.02, radial: 20, hs: 3 }), rib));
    trousers(rig, fabricMat(0x2c4a78, 'denim', { pattern: 'denim', prep: [6, 6] }), { loose: 0.018 });
    shoes(rig, fabricMat(0xf4f4f2, 'leather'), lam(0xd8c8a8)); } },
  tshirt: { build(rig) { const P = rig.P, jersey = fabricMat(0xf7f7f5, 'jersey');
    addM(rig.root, torsoGeo(offR(P, 0.014), 0.86, 1.52, { hs: 24 }), jersey);
    const nk = new T.Mesh(new T.TorusGeometry(P.torso(1.52) + 0.014, 0.01, 8, 28), fabricMat(0xf7f7f5, 'rib')); nk.rotation.x = Math.PI / 2; nk.scale.y = 0.68; nk.position.y = 1.52; rig.root.add(nk);
    const logo = canvasTex(128, 128, (g, w, h) => { g.strokeStyle = '#0f3a2c'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.fillStyle = '#0f3a2c'; g.font = `bold 64px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('W', 64, 68); });
    frontStrip(P, 1.36, 1.24, 0.12, 0.12, 0.016, new T.MeshStandardMaterial({ map: logo, transparent: true, roughness: 0.9 }), rig.root);
    sleeves(rig, jersey, 0, 0.3, 0.016, (s) => s * 0.03);
    trousers(rig, fabricMat(0x34558a, 'denim', { pattern: 'denim', prep: [6, 6] }), { loose: 0.016 }); shoes(rig, fabricMat(0xf4f4f2, 'leather'), lam(0xb83a2a)); } },
  sportswear: { female: true, build(rig) { const P = rig.P, tech = fabricMat(0xf07a2a, 'mesh'), black = fabricMat(0x141416, 'jersey');
    addM(rig.root, torsoGeo(offR(P, 0.008), 0.92, 1.47, { hs: 22 }), tech);
    seat(rig, black, 0.76, 1.0, 0.012); pantLegs(rig, black, 0, 0.88, 0.006);
    const hb = new T.Mesh(new T.TorusGeometry(0.094, 0.014, 8, 28), tech); hb.rotation.x = Math.PI / 2 - 0.15; hb.position.y = 1.79; rig.root.add(hb);
    shoes(rig, fabricMat(0xf2f2f2, 'mesh'), lam(0xf07a2a)); } },
  pajamas: { build(rig) { const P = rig.P, pj = fabricMat(0xffffff, 'poplin', { pattern: 'pyjama', prep: [6, 6] }), pipe = fabricMat(0x1f3a6a, 'satin');
    addM(rig.root, torsoGeo(offR(P, 0.028), 0.86, 1.5, { gap: (t) => (t > 0.7 ? (t - 0.7) * 1.6 : 0.0), hs: 24 }), pj);
    frontStrip(P, 1.46, 0.88, 0.02, 0.02, 0.03, pipe, rig.root); for (let y = 1.38; y > 0.92; y -= 0.11) sph(0.008, mBtnPearl, 0, y, P.torso(y) * 0.66 + 0.035, rig.root);
    sleeves(rig, pj, 0, 0.95, 0.024, (s) => s * 0.012); trousers(rig, pj, { loose: 0.032, wide: 0.012, belt: false });
    shoes(rig, fabricMat(0x1f2a44, 'fleece'), lam(0x2a1a10)); } },
  onesie: { build(rig) { const P = rig.P, fl = fabricMat(0x4f9a4c, 'fleece'), belly = fabricMat(0xc5e1a5, 'fleece'), spike = fabricMat(0xf3d36b, 'fleece');
    addM(rig.root, torsoGeo(offR(P, 0.034), 0.76, 1.56, { hs: 28 }), fl);
    addM(rig.root, torsoGeo(offR(P, 0.04), 0.86, 1.32, { th: (u) => -0.62 + u * 1.24, radial: 20, hs: 14 }), belly);
    pantLegs(rig, fl, 0, 1.06, 0.03, (s) => s * 0.01); sleeves(rig, fl, 0, 1.0, 0.028);
    const hood = new T.Mesh(new T.SphereGeometry(0.15, 32, 20, Math.PI * 0.3, Math.PI * 1.4), fl); hood.position.set(0, 1.74, -0.005); hood.rotation.y = Math.PI; hood.scale.set(0.95, 1.15, 1.02); rig.root.add(hood);
    [-1, 1].forEach(sd => { const e = sph(0.026, lam(0xffffff), sd * 0.06, 1.86, 0.08, rig.root); sph(0.012, lam(0x111111), sd * 0.06, 1.86, 0.1, rig.root); });
    for (let i = 0; i < 9; i++) { const k = i / 8, a = -0.2 + k * 2.2; const sp = new T.Mesh(new T.ConeGeometry(0.035 - k * 0.012, 0.09 - k * 0.03, 10), spike); const y = i < 4 ? 1.9 - i * 0.07 : 1.62 - (i - 4) * 0.14, z = i < 4 ? -0.12 - i * 0.02 : -P.torso(y) * 0.66 - 0.05; sp.position.set(0, y, z); sp.rotation.x = -0.8 - k * 0.6; rig.root.add(sp); }
    const pts = [new T.Vector3(0, 0.9, -0.12), new T.Vector3(0, 0.72, -0.3), new T.Vector3(0, 0.45, -0.5), new T.Vector3(0, 0.22, -0.62)];
    const curve = new T.CatmullRomCurve3(pts); const tg = surf(20, 24, (u, t) => { const p = curve.getPoint(1 - t), r = 0.012 + t * 0.075, th = u * Math.PI * 2; return [Math.sin(th) * r + p.x, p.y + Math.cos(th) * r * 0.6, p.z + Math.cos(th) * r * 0.3]; }); addM(rig.root, tg, fl);
    shoes(rig, fl); } },
};
const ACC = {
  'Windy'(rig) { const knit = fabricMat(0xa3202e, 'knit'); const P = rig.P; const s = new T.Mesh(new T.TorusGeometry(P.torso(1.52) + 0.04, 0.03, 12, 28), knit); s.rotation.x = Math.PI / 2; s.scale.y = 0.7; s.position.y = 1.52; rig.root.add(s); frontStrip(P, 1.5, 1.12, 0.07, 0.07, 0.06, knit, rig.root, 0.06); },
  'Rain'(rig) { const u = new T.Group(); u.position.set(0.32, 0.08, 0.1); rig.root.add(u); cyl(0.008, 0.008, 1.55, lam(0x1a1a1a, { metalness: 0.6 }), 0, 0.78, 0, u); const hook = new T.Mesh(new T.TorusGeometry(0.04, 0.01, 8, 16, Math.PI), fabricMat(0x5a3a22, 'leather')); hook.position.y = 0.02; hook.rotation.z = Math.PI; u.add(hook);
    const c = new T.Mesh(new T.ConeGeometry(0.62, 0.26, 8, 1, true), fabricMat(0xf2c230, 'satin', { rep: [4, 2] })); c.position.y = 1.62; c.castShadow = true; u.add(c); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; const rb = cyl(0.004, 0.004, 0.66, lam(0x222222), Math.sin(a) * 0.3, 1.6, Math.cos(a) * 0.3, u); rb.rotation.set(Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1); } },
  'Snow'(rig) { const coat = fabricMat(0xb08655, 'herring'); jacket(rig, coat, { y0: 0.42, flare: 0.1, openY: 1.0, buttons: [1.0, 0.86, 0.72], pockets: true });
    const b = new T.Mesh(new T.SphereGeometry(0.118, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), fabricMat(0x2f6b4f, 'rib', { rep: [24, 3] })); b.position.set(0, 1.75, 0.01); b.scale.y = 1.15; rig.root.add(b); sph(0.04, fabricMat(0xf2f2f2, 'fleece'), 0, 1.89, 0.01, rig.root); },
  'Sunset'(rig) { const lens = new T.MeshPhysicalMaterial({ color: 0x1a1208, roughness: 0.05, metalness: 0.3, clearcoat: 1, envMapIntensity: 1.5 }), gold = lam(0xc9a046, { metalness: 0.9, roughness: 0.25 });
    [-1, 1].forEach(sd => { const l = new T.Mesh(new T.CircleGeometry(0.03, 24), lens); l.position.set(sd * 0.042, 1.75, 0.106); rig.root.add(l); const rim = new T.Mesh(new T.TorusGeometry(0.03, 0.003, 6, 24), gold); rim.position.copy(l.position); rig.root.add(rim); }); box(0.022, 0.003, 0.003, gold, 0, 1.755, 0.108, rig.root); },
};
const fab = (c, extra) => (extra ? lam(c, Object.assign({ roughness: 0.92 }, extra)) : fabricMat(c, 'knit'));
const OUTFIT_NAME = { tshirt: 'T-Shirt', hoodie: 'Hoodie', sportswear: 'Sportswear', pajamas: 'Pajamas', suit: 'Power Suit', onesie: 'Dino Onesie', dress: 'Party Dress', tuxedo: 'Tuxedo' };
function dressedMannequin(outfit, weatherLabel) {
  const def = OUTFITS[outfit] || OUTFITS.suit; const rig = bodyRig(!!def.female); mannequinHead(rig);
  def.build(rig);
  if (weatherLabel) { const key = Object.keys(ACC).find(k => weatherLabel.indexOf(k) === 0); if (key) ACC[key](rig); }
  rig.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return rig.root;
}


// ================= avatars (players + NPC tailors) =================
const SKINS = [0xf1c9a5, 0xd9a47a, 0xa86b45, 0x6e4128];
const HAIRS = [0x2a1a10, 0x5a3a1e, 0x9a6a3a, 0xd8c08a, 0x141414, 0xb8b8b8];
function labelSprite(text, color) {
  const t = canvasTex(512, 112, (g, w, h) => { g.font = `600 42px Didot, "Bodoni 72", ${SERIF}`; const tw = Math.min(w - 24, g.measureText(text).width + 70);
    g.fillStyle = 'rgba(245,236,216,.95)'; roundRect(g, (w - tw) / 2, 14, tw, 78, 10); g.fill(); g.strokeStyle = '#b8892f'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = 'rgba(184,137,47,.6)'; g.lineWidth = 1.5; roundRect(g, (w - tw) / 2 + 7, 21, tw - 14, 64, 6); g.stroke();
    g.fillStyle = color || '#b8892f'; g.beginPath(); g.arc((w - tw) / 2 + 22, 53, 7, 0, 7); g.fill();
    g.fillStyle = '#2a1e16'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2 + 8, 55); });
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(1.5, 0.33, 1); return s;
}
function bubbleTex(text) {
  return canvasTex(512, 200, (g, w, h) => { g.font = `34px ${SERIF}`; const lines = wrap(g, text, w - 60).slice(0, 3); const bh = 30 + lines.length * 42; g.fillStyle = 'rgba(247,240,224,.97)'; roundRect(g, 10, h - bh - 30, w - 20, bh, 18); g.fill(); g.strokeStyle = '#b8892f'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.moveTo(w / 2 - 16, h - 31); g.lineTo(w / 2, h - 4); g.lineTo(w / 2 + 16, h - 31); g.fill(); g.fillStyle = COL.ink; g.textAlign = 'center'; lines.forEach((l, i) => g.fillText(l, w / 2, h - bh - 30 + 46 + i * 42)); });
}
function makeAvatar(o) {
  const female = o.body === 'f', P = female ? BODY.f : BODY.m;
  const hex = (o.color || 'd9a54a');
  const g = new T.Group(); const parts = {};
  const skinC = typeof o.skin === 'number' ? (o.skin < 8 ? SKINS[o.skin % SKINS.length] : o.skin) : SKINS[(o.id || 0) % SKINS.length];
  const mSkin = new T.MeshPhysicalMaterial({ color: skinC, roughness: 0.55, sheen: 0.35, sheenColor: new T.Color(0xffd8c0), sheenRoughness: 0.6, envMapIntensity: 0.4 });
  const mVest = fabricMat('#' + hex, 'twill'), mShirt = fabricMat(0xf6f3ee, 'poplin'), mTrou = fabricMat(o.trousers || 0x26262e, 'twill'), mShoe = fabricMat(0x24140a, 'leather');
  const mDark = lam(0x111111), mHair = lam(o.hair != null ? o.hair : HAIRS[(o.id || 0) % HAIRS.length], { roughness: 0.8 });
  const mTape = fabricMat(0xf2c230, 'satin', { rep: [1, 6] }), mBtn = lam(0xd8a840, { metalness: 0.9, roughness: 0.3 });
  const hip = new T.Group(); hip.position.y = HIPY; g.add(hip); parts.hip = hip;
  [-1, 1].forEach(sd => { const leg = new T.Group(); leg.position.set(sd * P.hipX, 0, 0); hip.add(leg);
    addM(leg, limbGeo(LEG, LEGLEN, { off: 0.02, extra: (s) => s * 0.006, radial: 18, hs: 12 }), mTrou);
    const sh = new T.Mesh(new T.SphereGeometry(1, 18, 10), mShoe); sh.scale.set(0.05, 0.042, 0.13); sh.position.set(0, -LEGLEN - 0.025, 0.055); sh.castShadow = true; leg.add(sh);
    const so = new T.Mesh(new T.CylinderGeometry(1, 1, 0.02, 16), lam(0x120a06)); so.scale.set(0.05, 1, 0.13); so.position.set(0, -LEGLEN - 0.058, 0.055); leg.add(so);
    parts[sd < 0 ? 'legL' : 'legR'] = leg; });
  const torso = new T.Group(); hip.add(torso); parts.torso = torso;
  const tb = new T.Group(); tb.position.y = -HIPY; torso.add(tb); const rig = { P, lod: true, root: tb };
  addM(tb, torsoGeo(offR(P, 0.02), 0.76, 1.0, { hs: 6, radial: 28 }), mTrou);
  addM(tb, torsoGeo(offR(P, 0.008), 0.92, 1.53, { hs: 14, radial: 32 }), mShirt);
  const col = new T.Mesh(new T.TorusGeometry(P.torso(1.53) + 0.012, 0.016, 6, 20), mShirt); col.rotation.x = Math.PI / 2; col.scale.y = 0.7; col.position.y = 1.535; tb.add(col);
  const rV = offR(P, 0.017);
  addM(tb, torsoGeo(rV, 0.9, 1.16, { hs: 8, radial: 32 }), mVest);
  addM(tb, torsoGeo(rV, 1.16, 1.44, { gap: (t) => 0.08 + t * 0.55, hs: 10, radial: 32 }), mVest);
  [0.97, 1.05, 1.13].forEach(y => sph(0.011, mBtn, 0, y, rV(y) * 0.66 + 0.004, tb));
  [-1, 1].forEach(sd => { const th = sd * 0.7, y = 1.02, r = rV(y) + 0.002; const pk = box(0.07, 0.012, 0.004, lam(new T.Color('#' + hex).multiplyScalar(0.7)), Math.sin(th) * r, y, Math.cos(th) * r * 0.66, tb); pk.rotation.y = th; });
  bowTie(rig, fabricMat(o.tie != null ? o.tie : 0x141414, 'satin'), 1.49);
  [-1, 1].forEach(sd => frontStrip(P, 1.5, 1.08, 0.026, 0.026, 0.03, mTape, tb, sd * 0.075));
  [-1, 1].forEach(sd => { const arm = new T.Group(); arm.position.set(sd * P.shX, SHY - HIPY, 0); torso.add(arm);
    addM(arm, limbGeo(ARM, ARMLEN, { off: 0.012, to: 0.95, radial: 16, hs: 10 }), mShirt); const shs = new T.Mesh(new T.SphereGeometry(0.062, 16, 10), mShirt); arm.add(shs);
    const hand = new T.Mesh(new T.SphereGeometry(1, 14, 10), mSkin); hand.scale.set(0.03, 0.06, 0.042); hand.position.set(0, -ARMLEN - 0.045, 0.005); hand.castShadow = true; arm.add(hand);
    if (sd < 0) { sph(0.035, fabricMat(0xb3232a, 'satin'), 0.035, -0.5, 0.03, arm); for (let k = 0; k < 4; k++) { const pn = cyl(0.003, 0.003, 0.05, lam(0xdddddd), 0.035 + Math.cos(k) * 0.02, -0.47, 0.03 + Math.sin(k) * 0.02, arm); pn.rotation.z = 0.4; } }
    parts[sd < 0 ? 'armL' : 'armR'] = arm; });
  const head = new T.Group(); head.position.y = 1.72 - HIPY; torso.add(head); parts.head = head;
  cyl(0.047, 0.052, 0.16, mSkin, 0, -0.14, 0, head);
  const hd = sph(0.13, mSkin, 0, 0, 0, head); hd.scale.set(female ? 0.9 : 0.93, 1.1, 0.98);
  [-1, 1].forEach(sd => { const ear = sph(0.028, mSkin, sd * 0.12, -0.005, 0, head); ear.scale.set(0.55, 1, 0.8); const eye = sph(0.017, lam(0xffffff, { roughness: 0.2 }), sd * 0.044, 0.025, 0.112, head); sph(0.009, mDark, sd * 0.044, 0.025, 0.126, head); const brow = box(0.045, 0.009, 0.01, mHair, sd * 0.045, 0.062, 0.118, head); brow.rotation.z = sd * -0.08; });
  const nose = sph(0.02, mSkin, 0, -0.008, 0.128, head); nose.scale.set(0.8, 1.2, 1);
  const smile = new T.Mesh(new T.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), lam(0x7a3a2a)); smile.position.set(0, -0.05, 0.118); smile.rotation.z = Math.PI; head.add(smile);
  const hairCap = new T.Mesh(new T.SphereGeometry(0.137, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mHair); hairCap.position.set(0, 0.012, -0.012); hairCap.rotation.x = -0.25; head.add(hairCap);
  if (female) { const bun = sph(0.06, mHair, 0, 0.05, -0.13, head); const back = new T.Mesh(new T.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.4), mHair); back.position.set(0, 0, -0.01); back.scale.set(1, 1.15, 1.02); head.add(back); }
  if (o.glasses) { [-1, 1].forEach(sd => { const r = new T.Mesh(new T.TorusGeometry(0.026, 0.004, 6, 16), mBtn); r.position.set(sd * 0.044, 0.025, 0.126); head.add(r); }); box(0.026, 0.004, 0.004, mBtn, 0, 0.03, 0.128, head); }
  if (o.scarf) { const sc = new T.Mesh(new T.TorusGeometry(0.075, 0.03, 8, 18), fabricMat(o.scarf, 'knit')); sc.rotation.x = Math.PI / 2; sc.position.y = -0.19; head.add(sc); box(0.065, 0.28, 0.03, fabricMat(o.scarf, 'knit'), 0.055, -0.34, 0.11, head); }
  const hat = o.hat || 'cap', hy = 0.0;
  if (hat === 'cap') { const c = cyl(0.14, 0.145, 0.065, fabricMat(0x4a4a52, 'herring'), 0, 0.1, 0, head); c.scale.z = 1.06; const br = box(0.2, 0.018, 0.11, fabricMat(0x4a4a52, 'herring'), 0, 0.078, 0.135, head); br.rotation.x = 0.15; }
  if (hat === 'beanie') { const b = new T.Mesh(new T.SphereGeometry(0.145, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), fabricMat(0x2f6b4f, 'rib', { rep: [24, 3] })); b.position.y = 0.03; b.scale.y = 1.1; head.add(b); cyl(0.147, 0.147, 0.05, fabricMat(0x2f6b4f, 'rib', { rep: [24, 1] }), 0, 0.035, 0, head); sph(0.042, fabricMat(0xf2c230, 'fleece'), 0, 0.2, 0, head); }
  if (hat === 'tophat') { const silk = fabricMat(0x111111, 'satin'); cyl(0.1, 0.095, 0.25, silk, 0, 0.23, 0, head); cyl(0.19, 0.19, 0.018, silk, 0, 0.1, 0, head); cyl(0.102, 0.102, 0.04, fabricMat(0x7a1220, 'satin'), 0, 0.13, 0, head); }
  if (hat === 'fedora') { const felt = fabricMat(0x6b5038, 'fleece'); cyl(0.12, 0.14, 0.12, felt, 0, 0.155, 0, head); cyl(0.235, 0.235, 0.016, felt, 0, 0.095, 0, head); cyl(0.142, 0.142, 0.032, fabricMat(0x2a1a10, 'satin'), 0, 0.115, 0, head); const f = new T.Mesh(new T.ConeGeometry(0.02, 0.22, 6), lam(0xd04545)); f.position.set(0.12, 0.22, -0.02); f.rotation.z = -0.6; head.add(f); }
  if (hat === 'boater') { const straw = fabricMat(0xe2c27a, 'herring', { rep: [20, 4] }); cyl(0.125, 0.13, 0.085, straw, 0, 0.135, 0, head); cyl(0.23, 0.23, 0.014, straw, 0, 0.095, 0, head); cyl(0.131, 0.131, 0.032, fabricMat(0x141414, 'satin'), 0, 0.115, 0, head); }
  if (o.lantern) { const l = new T.Group(); l.position.set(0, -ARMLEN - 0.06, 0.05); parts.armR.add(l); box(0.08, 0.12, 0.08, mBulb, 0, -0.06, 0, l); glow(0, -0.06, 0, 0.6, 0xffc060, l); }
  if (o.name) { const lab = labelSprite(o.name, '#' + hex); lab.position.y = 2.22; g.add(lab); parts.label = lab; }
  const bub = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false })); bub.scale.set(1.9, 0.74, 1); bub.position.y = 2.72; bub.visible = false; g.add(bub); parts.bubble = bub;
  const heart = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(128, 128, (q) => { q.font = '100px serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('❤️', 64, 70); }), transparent: true, depthWrite: false })); heart.scale.set(0.5, 0.5, 1); heart.visible = false; g.add(heart); parts.heart = heart;
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
  g.userData = { parts, walk: 0, emote: null, emoteT: 0, bubbleT: 0, speed: 0 };
  return lite(g);
}
function say(av, text, secs) { const p = av.userData.parts; if (p.bubble.material.map) p.bubble.material.map.dispose(); p.bubble.material.map = bubbleTex(text); p.bubble.material.needsUpdate = true; p.bubble.visible = true; av.userData.bubbleT = secs || 6; }
function emote(av, name) { av.userData.emote = name; av.userData.emoteT = name === 'dance' ? 3.2 : name === 'jump' ? 0.7 : 2.0; }
function animateAvatar(av, dt, t) {
  const u = av.userData, p = u.parts; u.walk += dt * (u.speed > 0.2 ? 9 : 0);
  const sw = u.speed > 0.2 ? Math.sin(u.walk) * 0.6 : 0;
  p.legL.rotation.x = sw; p.legR.rotation.x = -sw; p.armL.rotation.x = -sw * 0.8; p.armR.rotation.x = sw * 0.8; p.armR.rotation.z = 0.08; p.armL.rotation.z = -0.08;
  p.hip.position.y = HIPY; p.torso.rotation.y = 0; p.head.rotation.y = 0;
  if (u.emoteT > 0) {
    u.emoteT -= dt; const k = u.emote;
    if (k === 'wave') { p.armR.rotation.z = 2.6 + Math.sin(t * 14) * 0.35; p.armR.rotation.x = 0; }
    if (k === 'dance') { p.hip.position.y = HIPY + Math.abs(Math.sin(t * 8)) * 0.12; p.torso.rotation.y = Math.sin(t * 4) * 0.7; p.armL.rotation.z = -2.4 + Math.sin(t * 8) * 0.4; p.armR.rotation.z = 2.4 - Math.sin(t * 8) * 0.4; p.legL.rotation.x = Math.sin(t * 8) * 0.4; p.legR.rotation.x = -Math.sin(t * 8) * 0.4; }
    if (k === 'jump') { const f = 1 - u.emoteT / 0.7; p.hip.position.y = HIPY + Math.sin(f * Math.PI) * 0.6; p.armL.rotation.z = -2.8; p.armR.rotation.z = 2.8; }
    if (k === 'heart') { p.heart.visible = true; const f = 1 - u.emoteT / 2; p.heart.position.y = 2.0 + f * 1.2; p.heart.material.opacity = 1 - f; p.armL.rotation.x = -1.2; p.armR.rotation.x = -1.2; p.armL.rotation.z = 0.5; p.armR.rotation.z = -0.5; }
    if (u.emoteT <= 0) { u.emote = null; p.heart.visible = false; }
  } else p.head.rotation.y = Math.sin(t * 0.7 + av.id) * 0.15;
  if (u.bubbleT > 0) { u.bubbleT -= dt; if (u.bubbleT <= 0) p.bubble.visible = false; }
}

// NPC tailors
const NPC = [
  { name: 'The Master', hat: 'tophat', color: '7a1e2c', skin: 0, hair: 0xb8b8b8, glasses: true, tie: 0xd8a840, x: -7.4, z: -9.6, line: 'Weekly plan and style advice. Every Sunday we meet to plan your week.' },
  { name: 'The Apprentice', hat: 'cap', color: 'b5532a', skin: 1, hair: 0x9a6a3a, x: -6.2, z: -8.6, line: 'I digitise your wardrobe: one photo per garment and I never forget it.' },
  { name: 'The Lookout', hat: 'beanie', color: '2f6b4f', skin: 2, hair: 0x141414, body: 'f', x: 6.2, z: -8.6, line: 'I watch the weather all night. Rain at 8 a.m.? Umbrella added.', lantern: true },
  { name: 'The Fabric Hunter', hat: 'fedora', color: '6b4a2a', skin: 1, hair: 0x2a1a10, scarf: 0x8a1a2a, tie: 0x8a1a2a, x: 7.4, z: -9.6, line: 'Premium finds that complete your capsule wardrobe. Rare, like me.' },
];
const npcs = NPC.map((n, i) => { const a = makeAvatar(Object.assign({ id: i }, n)); a.position.set(n.x, 0, n.z); a.rotation.y = Math.atan2(-n.x * 0.15, 3); scene.add(a);
  const hit = new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 2, 8), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 1; a.add(hit); register(hit, 'npc', { n, a }, 6); obst(n.x, n.z, 0.35, 0.35); a.userData.npc = n; return a; });

// ================= fitting room =================
const FIT = { x: -9.5, z: -6 };
cyl(2.3, 2.4, 0.16, mMarbleW, FIT.x, 0.08, FIT.z, null, 48); cyl(2.32, 2.32, 0.02, mGoldF, FIT.x, 0.17, FIT.z, null, 48);
obst(FIT.x, FIT.z, 1.0, 1.0);
// FIT_SOFT: soft, indirect-looking light for the fitting room (dimmer key with a very soft edge + two low warm fills)
{ const key = spot(FIT.x + 3.2, 5.8, FIT.z + 0.6, FIT.x, 1.3, FIT.z, 13, 0.7, 0xffe8cc); key.penumbra = 1; key.decay = 1.2;
  [[2.2, 1.6, -1.6], [2.2, 1.6, 1.6]].forEach(([dx, y, dz]) => { const f = new T.PointLight(0xffd9b0, 3, 5, 1.5); f.position.set(FIT.x + dx, y, FIT.z + dz); scene.add(f); }); }
{ const g = new T.Group(); g.position.set(FIT.x - 2.6, 0, FIT.z); g.rotation.y = RY.W; scene.add(g);
  box(4.6, 3.6, 0.12, mFrame, 0, 2.1, -0.05, g); const mirTex = canvasTex(512, 384, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#7d8b98'); gr.addColorStop(0.5, '#3c4652'); gr.addColorStop(1, '#6b7886'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.13)'; [60, 200, 340].forEach((x, i) => { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 70 + i * 20, 0); c.lineTo(x - 80 + i * 20, h); c.lineTo(x - 150, h); c.fill(); }); });
  const mir = new T.Mesh(new T.PlaneGeometry(4.2, 3.2), std({ map: mirTex, metalness: 0.4, roughness: 0.12, envMapIntensity: 1.6 })); mir.position.set(0, 2.1, 0.02); g.add(mir);
  const st = canvasTex(1024, 200, (c, w, h) => { c.fillStyle = COL.brown; c.fillRect(0, 0, w, h); c.strokeStyle = COL.gold; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.textAlign = 'center'; c.fillStyle = COL.gold2; c.font = `72px ${SERIF}`; c.fillText('THE FITTING ROOM', w / 2, 92); c.fillStyle = COL.cream; c.font = `italic 36px ${SERIF}`; c.fillText('Click the calendar or the window. The tailors re-dress you.', w / 2, 158); });
  const sm = new T.Mesh(new T.PlaneGeometry(4.6, 0.9), basic(st)); sm.position.set(0, 4.35, 0.05); g.add(sm); }
// fitting-room mannequin on its brass base
const man = new T.Group(); man.position.set(FIT.x, 0.17, FIT.z); man.rotation.y = Math.PI / 2; scene.add(man);
const mStand = lam(0x2a2a2e, { metalness: 0.6, roughness: 0.4 });
cyl(0.3, 0.33, 0.04, lam(0xc9a046, { metalness: 0.9, roughness: 0.3 }), 0, 0.02, 0, man);
let dressed = null; const fit = { ev: 1, we: 0 };
// ---- outfit pack (CC BY 4.0 00amza, "Father Male Outfit Pack"): one body + 10 outfits made for it ----
const PACK = { gltf: null, tried: false, H: 1.85 };
const PACK_EVENT = { tshirt: ['Father_Skin_1', 'T-Shirt & Jeans'], onesie: ['Father_Skin_6', 'Hawaiian Chill'], pajamas: ['Father_Skin_6', 'Hawaiian Chill'],
  sportswear: ['Father_Skin_8', 'Football Kit'], hoodie: ['Father_Skin_3', 'Hoodie Jacket'], suit: ['Father_Skin_2', 'Smart Vest'],
  dress: ['Father_Skin_5', 'Date-Night Shirt'], tuxedo: ['Father_Skin_9', 'Black Suit'] };
const PACK_WEATHER = { Windy: ['Father_Skin_3', 'Hoodie Jacket'], Snow: ['Father_Skin_Noel', 'Winter Coat & Hat'], Sunset: ['Father_Skin_7', 'Beach Look + Shades'] };
function packChoice(e, w) { const k = Object.keys(PACK_WEATHER).find(k => w.label.indexOf(k) === 0); return k ? PACK_WEATHER[k] : (PACK_EVENT[e.outfit] || PACK_EVENT.tshirt); }
function outfitName(e, w) { return PACK.gltf ? packChoice(e, w || D.weather[fit.we % D.weather.length])[1] : (OUTFIT_NAME[e.outfit] || e.outfit); }
function loadPack(done) {
  const src = D.models && D.models.outfits; if (PACK.tried || !src || !window.THREE_GLTFLoader) return; PACK.tried = true;
  try { new window.THREE_GLTFLoader().load(src, (gltf) => { PACK.gltf = gltf; gltf.scene.traverse(o => { if (o.isMesh) { o.userData.shared = true; o.castShadow = true; o.receiveShadow = true; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m) { m.roughness = 0.9; m.envMapIntensity = 0.4; } }); } }); done(); }, undefined, () => {}); } catch (err) { }
}
function packMannequin(e, w) {
  const g = new T.Group(), c = PACK.gltf.scene.clone(true), pick = packChoice(e, w)[0];
  const rootN = c.getObjectByName('RootNode') || c; rootN.children.forEach(o => { if (o.name.indexOf('Father_Skin') === 0) o.visible = (o.name === pick); });
  c.updateMatrixWorld(true); const b = new T.Box3(); c.traverse(o => { if (o.isMesh && o.parent.visible !== false && o.parent.name.indexOf('Father_Skin') !== 0) b.expandByObject(o); });
  const k = PACK.H / Math.max(0.01, b.max.y - b.min.y); c.scale.multiplyScalar(k); c.position.y = -b.min.y * k; g.add(c);
  if (w.label.indexOf('Rain') === 0) ACC.Rain({ root: g, P: BODY.m });
  return g;
}
function dress() {
  if (dressed) { man.remove(dressed); dressed.traverse(o => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); }
  const e = D.events[fit.ev % D.events.length], w = D.weather[fit.we % D.weather.length];
  dressed = lite(PACK.gltf ? packMannequin(e, w) : dressedMannequin(e.outfit, w.label)); dressed.position.y = 0.04; man.add(dressed);
  drawCalendar(); loadPack(dress);
}

const calTex = canvasTex(640, 820, () => {});
function drawCalendar() {
  const g = calTex.userData.ctx, w = 640, h = 820; const e = D.events[fit.ev % D.events.length], we = D.weather[fit.we % D.weather.length];
  g.fillStyle = COL.paper; g.fillRect(0, 0, w, h); g.fillStyle = COL.red; g.fillRect(0, 0, w, 120);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `bold 46px ${SERIF}`; g.fillText('TOMORROW', w / 2, 60); g.font = `italic 28px ${SERIF}`; g.fillText('your calendar', w / 2, 100);
  g.fillStyle = COL.ink; g.font = `bold 58px ${SERIF}`; wrap(g, e.label, w - 60).forEach((l, i) => g.fillText(l, w / 2, 210 + i * 64));
  g.font = `30px ${SERIF}`; g.fillStyle = '#6b4a26'; g.fillText('Weather: ' + we.label, w / 2, 330);
  g.fillStyle = COL.brown; roundRect(g, 40, 370, w - 80, 120, 14); g.fill(); g.fillStyle = COL.gold2; g.font = `28px ${SERIF}`; g.fillText('The tailors prepared:', w / 2, 415); g.fillStyle = COL.cream; g.font = `bold 44px ${SERIF}`; g.fillText(outfitName(e, we), w / 2, 468);
  g.save(); g.translate(w / 2, 600); g.rotate(-0.04); g.fillStyle = '#f7e27a'; g.fillRect(-230, -70, 460, 150); g.fillStyle = COL.red; g.beginPath(); g.arc(0, -60, 9, 0, 7); g.fill(); g.fillStyle = COL.ink; g.font = `italic 34px ${SERIF}`; wrap(g, '“' + e.note + '”', 420).forEach((l, i, a) => g.fillText(l, 0, 10 + i * 40 - (a.length - 1) * 20)); g.restore();
  g.fillStyle = '#7a5520'; g.font = `italic 26px ${SERIF}`; g.fillText('click to change the event →', w / 2, 780);
  calTex.needsUpdate = true;
}
{ const g = new T.Group(); g.position.set(FIT.x + 0.4, 0, FIT.z - 2.7); g.rotation.y = 1.03; scene.add(g);
  box(0.08, 2.6, 0.08, mDoor, -0.8, 1.3, -0.05, g); box(0.08, 2.6, 0.08, mDoor, 0.8, 1.3, -0.05, g); box(1.75, 2.2, 0.06, mDoor, 0, 1.6, -0.06, g);
  const m = new T.Mesh(new T.PlaneGeometry(1.6, 2.05), basic(calTex)); m.position.set(0, 1.6, -0.02); g.add(m); register(m, 'calendar', null, 8); obst(FIT.x + 0.4, FIT.z - 2.7, 0.9, 0.3); }
const winTex = canvasTex(512, 600, () => {});
function drawWindow(t) {
  const g = winTex.userData.ctx, w = 512, h = 600; const lab = D.weather[fit.we % D.weather.length].label;
  const sky = { 'Full moon': ['#0b1a3f', '#22336b'], 'Windy': ['#56657a', '#8a9aac'], 'Rain': ['#2b3440', '#4a5563'], 'Snow': ['#9fb3c8', '#dbe6f0'], 'Sunset': ['#f08a4b', '#6a3d7a'] };
  const k = Object.keys(sky).find(s => lab.indexOf(s) === 0) || 'Full moon'; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, sky[k][0]); gr.addColorStop(1, sky[k][1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = rng(5);
  if (k === 'Full moon') { g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(360, 150, 60, 0, 7); g.fill(); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i))})`; g.fillRect(r() * w, r() * h * 0.7, 3, 3); } }
  if (k === 'Sunset') { g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(256, 430, 80, 0, 7); g.fill(); }
  if (k === 'Windy') { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 5; for (let i = 0; i < 8; i++) { const y = 60 + i * 65, x = ((t * 220 + i * 140) % (w + 300)) - 200; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 60, y - 30, x + 120, y + 30, x + 180, y); g.stroke(); } }
  if (k === 'Rain') { g.strokeStyle = 'rgba(200,220,255,.75)'; g.lineWidth = 3; for (let i = 0; i < 120; i++) { const x = r() * w, y = (r() * h + t * 900) % h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 26); g.stroke(); } }
  if (k === 'Snow') { g.fillStyle = '#fff'; for (let i = 0; i < 110; i++) { const x = (r() * w + Math.sin(t + i) * 20), y = (r() * h + t * 70) % h; g.beginPath(); g.arc(x, y, 3 + r() * 4, 0, 7); g.fill(); } }
  g.fillStyle = 'rgba(10,8,12,.85)'; let x = 0; const rr = rng(8); while (x < w) { const bw = 40 + rr() * 60, bh = 60 + rr() * 140; g.fillRect(x, h - bh, bw, bh); x += bw; }
  g.strokeStyle = '#4a2f1a'; g.lineWidth = 26; g.strokeRect(0, 0, w, h); g.lineWidth = 14; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h * 0.45); g.lineTo(w, h * 0.45); g.stroke();
  g.fillStyle = 'rgba(20,14,10,.85)'; g.fillRect(0, h - 64, w, 64); g.fillStyle = COL.gold2; g.font = `italic 30px ${SERIF}`; g.textAlign = 'center'; g.fillText('The Lookout’s window: ' + lab, w / 2, h - 22);
  winTex.needsUpdate = true;
}
{ const g = new T.Group(); g.position.set(FIT.x + 0.4, 0, FIT.z + 2.7); g.rotation.y = 2.11; scene.add(g);
  box(1.75, 2.15, 0.1, mFrame, 0, 1.75, -0.06, g); box(0.08, 1.4, 0.08, mDoor, 0, 0.7, -0.08, g); box(0.9, 0.06, 0.6, mDoor, 0, 0.03, -0.08, g);
  const m = new T.Mesh(new T.PlaneGeometry(1.55, 1.82), basic(winTex)); m.position.set(0, 1.75, 0); g.add(m); register(m, 'window', null, 8); obst(FIT.x + 0.4, FIT.z + 2.7, 0.9, 0.3); }

// ================= NFT gallery =================
const sparkles = [];
D.cards.forEach((c, i) => {
  const row = i < 4 ? 'B' : 'A'; const k = i % 4; const x = 7 + k * 2.5; const z = row === 'B' ? 6.6 : -6.6; const ry = row === 'B' ? Math.PI : 0;
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const tc = TIER[c.tier] || 0xcccccc;
  [[-0.5, 0.25], [0.5, 0.25], [0, -0.45]].forEach(([lx, lz]) => { const l = box(0.06, 2.2, 0.06, mDoor, lx, 1.05, lz, g); l.rotation.x = lz < 0 ? 0.35 : -0.12; });
  box(1.4, 0.06, 0.18, mDoor, 0, 0.92, 0.14, g);
  const fg = new T.Group(); fg.position.set(0, 1.62, 0.12); fg.rotation.x = -0.1; g.add(fg);
  box(1.42, 1.42, 0.06, lam(tc, { emissive: tc, emissiveIntensity: 0.25, metalness: 0.7, roughness: 0.3 }), 0, 0, -0.01, fg);
  const m = new T.Mesh(new T.PlaneGeometry(1.3, 1.3), basic(imgTex(c.src))); m.position.z = 0.025; fg.add(m);
  const lt = canvasTex(512, 96, (q, w, h) => { q.fillStyle = COL.brown; q.fillRect(0, 0, w, h); q.fillStyle = '#' + tc.toString(16).padStart(6, '0'); q.fillRect(0, 0, w, 8); q.textAlign = 'center'; q.fillStyle = COL.cream; q.font = `34px ${SERIF}`; q.fillText(c.name, w / 2, 52); q.fillStyle = COL.gold2; q.font = `italic 22px ${SERIF}`; q.fillText(c.tier.toUpperCase(), w / 2, 82); });
  const lb = new T.Mesh(new T.PlaneGeometry(1.2, 0.225), basic(lt)); lb.position.set(0, 0.7, 0.3); lb.rotation.x = -0.5; g.add(lb);
  const cone = new T.Mesh(new T.ConeGeometry(0.95, 3.2, 24, 1, true), new T.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.07, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); cone.position.set(0, 3.0, 0.3); g.add(cone);
  if (c.tier === 'Legendary' || c.tier === 'Epic') sparkles.push(glow(0, 2.5, 0.3, c.tier === 'Legendary' ? 1.6 : 1.0, tc, g));
  register(m, 'card', c, 8); obst(x, z, 0.75, 0.5);
});
header('The Collection', '8 tailors · 4 tiers · 21.000 combinations', 5, 10.75, 5.45, 0, RY.E);

// ================= golden needles =================
const needles = []; let found = 0;
const mGold = std({ color: 0xffc94a, emissive: 0x7a4a00, metalness: 0.95, roughness: 0.2, envMapIntensity: 1.2 });
[[-6.8, 18.5], [-11.5, 3.6], [-16.8, -10.8], [16.8, -10.8], [16.6, 10.9]].forEach(([x, z], i) => {
  const g = new T.Group(); g.position.set(x, 0.75, z); scene.add(g);
  const n = cyl(0.012, 0.004, 0.55, mGold, 0, 0, 0, g, 8); n.rotation.z = 0.6; const eye = new T.Mesh(new T.TorusGeometry(0.03, 0.007, 6, 14), mGold); eye.position.set(-0.16, 0.22, 0); eye.rotation.z = 0.6; g.add(eye);
  const gl = glow(0, 0, 0, 1.1, 0xffd060, g);
  const hit = new T.Mesh(new T.SphereGeometry(0.4, 8, 6), new T.MeshBasicMaterial({ visible: false })); g.add(hit);
  register(hit, 'needle', { i }, 6); needles.push({ g, gl, taken: false, x, z });
});

// ================= the drop =================
const DROP = { x: 0, z: -3.2 }; let dropState = 'locked'; let dropAnim = 0;
cyl(0.62, 0.7, 1.0, mMarbleB, DROP.x, 0.5, DROP.z, null, 32); cyl(0.74, 0.74, 0.08, mGoldF, DROP.x, 0.04, DROP.z, null, 32); cyl(0.66, 0.66, 0.05, mGoldF, DROP.x, 1.02, DROP.z, null, 32); obst(DROP.x, DROP.z, 0.75, 0.75);
{ const ds = spot(DROP.x, 5.6, DROP.z + 1.5, DROP.x, 1.2, DROP.z, 15, 0.55, 0xffe2a8); ds.penumbra = 1; ds.decay = 1.2; }
const glass = new T.Mesh(new T.BoxGeometry(1.0, 1.15, 1.0), std({ color: 0xcfe6ff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, envMapIntensity: 1.5, depthWrite: false })); glass.position.set(DROP.x, 1.62, DROP.z); scene.add(glass);
const qTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#2a1c14'; g.fillRect(0, 0, w, h); g.strokeStyle = COL.gold; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = COL.gold2; g.font = `bold 170px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', w / 2, h / 2 + 6); });
const mystery = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), new T.MeshBasicMaterial({ map: qTex, toneMapped: false })); mystery.position.set(DROP.x, 1.4, DROP.z); scene.add(mystery);
const prize = new T.Group(); prize.position.set(DROP.x, 1.06, DROP.z); prize.visible = false; scene.add(prize);
{ const c = fab(0x141418); const t = cyl(0.17, 0.16, 0.5, c, 0, 0.45, 0, prize); t.scale.z = 0.7; [-1, 1].forEach(s => { const a = cyl(0.05, 0.045, 0.45, c, s * 0.2, 0.47, 0, prize); a.rotation.z = s * 0.25; });
  const hood = new T.Mesh(new T.SphereGeometry(0.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), c); hood.position.set(0, 0.7, -0.07); hood.rotation.x = -1.1; prize.add(hood);
  const em = new T.Mesh(new T.PlaneGeometry(0.16, 0.16), new T.MeshBasicMaterial({ map: canvasTex(128, 128, (g) => { g.strokeStyle = COL.gold2; g.lineWidth = 7; g.beginPath(); g.moveTo(20, 108); g.lineTo(100, 20); g.stroke(); g.beginPath(); g.ellipse(102, 18, 9, 5, -0.8, 0, 7); g.stroke(); }), transparent: true, toneMapped: false })); em.position.set(0, 0.55, 0.122); prize.add(em);
  glow(0, 0.5, 0, 1.6, 0xffd060, prize); }
// WATCHES: surprise drop items (CC BY 4.0: Roberto Domínguez; Yevhen Artamonov). Brand logos hidden/replaced; one is picked at random when the drop opens.
const WATCHES = [], WATCH_INFO = { watch: 'Steel & Gold watch: square case, Roman numerals and a blue sapphire crown.', watch2: 'Olive Dial watch: fluted steel bezel, olive-green dial and day-date window.',
  whiskey: 'Night Shift whiskey: The Workshop No. 23, small batch, poured before you wake up.', cigars: 'Cedar cigar box: hand-rolled cigars and a wooden ashtray.', rifle: 'Display replica rifle: wood stock and steel finish, a collector\'s piece.' };
const PRIZE_FIT = { watch: [0.42, 0.32, -0.15], watch2: [0.42, 0.32, -0.15], whiskey: [0.5, 0.27, 0], cigars: [0.5, 0.2, -0.25], rifle: [0.78, 0.3, 0] };   // [size m, height, tilt]
let prizeKey = null;
const WATCH_HIDE = { watch: ['logo_19'], watch2: ['Object_18'] };   // brand logo / crown applique (+ case-back engraving & logo materials below)
['watch', 'watch2', 'whiskey', 'cigars', 'rifle'].forEach(key => {
  const src = D.models && D.models[key]; if (!src || !window.THREE_GLTFLoader) return;
  try { new window.THREE_GLTFLoader().load(src, (gltf) => { const w = gltf.scene; (WATCH_HIDE[key] || []).forEach(n => { const x = w.getObjectByName(n); if (x) x.visible = false; });
    w.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; if (ms.some(m => m && (/^logo/.test(m.name || '') || m.name === 'steel222'))) o.visible = false; o.castShadow = true; ms.forEach(m => { if (m && m.envMapIntensity !== undefined) m.envMapIntensity = 1.3; }); } });
    const b = new T.Box3().setFromObject(w), S = new T.Vector3(), C = new T.Vector3(); b.getSize(S); b.getCenter(C); const fitp = PRIZE_FIT[key] || [0.42, 0.32, -0.15]; const k = fitp[0] / Math.max(S.x, S.y, S.z);
    const holder = new T.Group(); w.position.copy(C).multiplyScalar(-1); holder.add(w); holder.scale.setScalar(k); holder.position.y = fitp[1]; holder.rotation.x = fitp[2]; holder.visible = false; holder.userData.key = key;
    if (!WATCHES.length) prize.children.slice().forEach(o => { if (!o.isSprite) prize.remove(o); });
    WATCHES.push(holder); prize.add(lite(holder)); if (prizeKey === null || prizeKey === key) pickPrize(prizeKey); }, undefined, () => {}); } catch (err) { }
});
function pickPrize(key) {           // random unless a key is given; shows that watch only
  if (!WATCHES.length) return; const h = WATCHES.find(x => x.userData.key === key) || WATCHES[Math.floor(Math.random() * WATCHES.length)];
  prizeKey = h.userData.key; WATCHES.forEach(x => { x.visible = x === h; });
}
const dropSign = canvasTex(512, 260, () => {});
function drawDropSign() { const g = dropSign.userData.ctx, w = 512, h = 260; g.fillStyle = COL.brown; g.fillRect(0, 0, w, h); g.strokeStyle = COL.gold; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.textAlign = 'center';
  g.fillStyle = COL.gold2; g.font = `46px ${SERIF}`; g.fillText(dropState === 'locked' ? 'THE DROP' : 'DROP UNLOCKED', w / 2, 66);
  g.fillStyle = COL.cream; g.font = `italic 28px ${SERIF}`; const txt = dropState === 'locked' ? `Golden needles found: ${found}/5` : (dropState === 'ready' ? 'Click to open the case' : D.drop.title);
  wrap(g, txt, w - 50).forEach((l, i) => g.fillText(l, w / 2, 130 + i * 38)); if (dropState === 'locked') { g.font = `22px ${SERIF}`; g.fillStyle = '#c9b48a'; wrap(g, 'Hidden inside and outside. They move every 30 seconds!', w - 60).forEach((l, i) => g.fillText(l, w / 2, 190 + i * 30)); }
  dropSign.needsUpdate = true; }
drawDropSign();
{ const m = new T.Mesh(new T.PlaneGeometry(1.0, 0.5), basic(dropSign)); m.position.set(DROP.x, 0.62, DROP.z + 0.71); scene.add(m); register(m, 'drop', null, 6);
  const m2 = m.clone(); m2.position.set(DROP.x, 0.62, DROP.z - 0.71); m2.rotation.y = Math.PI; scene.add(m2); register(m2, 'drop', null, 6); register(glass, 'drop', null, 6); }
const confetti = []; const confGeo = new T.PlaneGeometry(0.06, 0.03);
function burst() { const cols = [0xf3c76b, 0xb3232a, 0x3b82f6, 0x9b5cf0, 0xffffff]; for (let i = 0; i < 160; i++) { const m = new T.Mesh(confGeo, new T.MeshBasicMaterial({ color: cols[i % 5], side: T.DoubleSide })); m.position.set(DROP.x, 2, DROP.z); scene.add(m); confetti.push({ m, v: new T.Vector3((Math.random() - .5) * 4, 3 + Math.random() * 4, (Math.random() - .5) * 4), r: Math.random() * 10 }); } }

// ================= luxury decor =================
// velvet rope stanchions around the drop (opening towards the entrance)
{ const R = 1.5, posts = []; for (let i = 0; i < 7; i++) { const a = Math.PI * 0.5 + 0.55 + i * ((Math.PI * 2 - 1.1) / 6); posts.push([DROP.x + Math.cos(a) * R, DROP.z + Math.sin(a) * R]); }
  posts.forEach(([x, z]) => { cyl(0.16, 0.18, 0.04, mBrass, x, 0.02, z, null, 20); cyl(0.025, 0.025, 0.95, mBrass, x, 0.5, z, null, 12); sph(0.05, mBrass, x, 0.99, z); obst(x, z, 0.15, 0.15); });
  for (let i = 0; i < posts.length - 1; i++) { const [x1, z1] = posts[i], [x2, z2] = posts[i + 1];
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(x1, 0.92, z1), new T.Vector3((x1 + x2) / 2, 0.68, (z1 + z2) / 2), new T.Vector3(x2, 0.92, z2));
    const rope = new T.Mesh(new T.TubeGeometry(curve, 20, 0.025, 8, false), mVelvet); shade(rope, true); scene.add(rope); } }
// potted palms by the door
function palm(x, z) { const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
  cyl(0.3, 0.22, 0.55, mBrass, 0, 0.275, 0, g, 24); cyl(0.27, 0.27, 0.02, lam(0x2a1a10), 0, 0.54, 0, g, 24); cyl(0.04, 0.06, 0.9, woodMat(1, 2, 0x6b4a2a), 0, 0.95, 0, g);
  const mLeafP = lam(0x2f6b3a, { side: T.DoubleSide, roughness: 0.7 }); const r = rng(Math.round(x * 10 + z));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + r() * 0.3; const leaf = new T.Mesh(new T.ConeGeometry(0.13, 1.2, 4), mLeafP); leaf.scale.z = 0.12;
    const piv = new T.Group(); piv.position.y = 1.38; piv.rotation.y = a; g.add(piv); leaf.position.set(0, 0.55, 0); leaf.rotation.z = 0; const tilt = new T.Group(); tilt.rotation.z = -(0.7 + r() * 0.6); tilt.add(leaf); piv.add(tilt); shade(leaf, true); }
  obst(x, z, 0.35, 0.35); }
palm(-3.6, 10.9); palm(3.6, 10.9);
// tailor's clothing rail with jackets (south-west corner)
{ const g = new T.Group(); g.position.set(-15.2, 0, 10.6); scene.add(g);
  [-1.7, 1.7].forEach(x => { cyl(0.025, 0.025, 1.75, mBrass, x, 0.875, 0, g); cyl(0.2, 0.2, 0.03, mBrass, x, 0.015, 0, g); });
  const bar = cyl(0.02, 0.02, 3.4, mBrass, 0, 1.72, 0, g); bar.rotation.z = Math.PI / 2;
  [0x1f2a44, 0xb58a5a, 0x3a3a3f, 0x6e1a2a, 0x1f4a3a, 0xe8dcc0, 0x141414].forEach((c, i) => { const x = -1.35 + i * 0.45; const jg = new T.Group(); jg.position.set(x, 1.7, 0); jg.rotation.y = Math.PI / 2 + (i % 2 ? 0.08 : -0.08); g.add(jg);
    const hook = new T.Mesh(new T.TorusGeometry(0.04, 0.006, 6, 12, Math.PI * 1.5), mBrass); hook.position.y = 0.04; jg.add(hook);
    const hg = box(0.42, 0.02, 0.02, woodMat(1, 1, 0x8a6a45), 0, -0.02, 0, jg);
    const mJ = lam(c, { roughness: 0.9 }); box(0.44, 0.7, 0.1, mJ, 0, -0.38, 0, jg); box(0.06, 0.6, 0.08, mJ, -0.25, -0.33, 0, jg); box(0.06, 0.6, 0.08, mJ, 0.25, -0.33, 0, jg);
    const lap = new T.Mesh(new T.PlaneGeometry(0.06, 0.3), lam(0xf1e6cf)); lap.position.set(0, -0.15, 0.052); jg.add(lap); });
  obst(-15.2, 10.6, 1.8, 0.3); }
// chesterfield sofa + side table (south-east corner)
{ const tuft = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#6a1420'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 16; y < h; y += 32) for (let x = (y / 32 % 2) * 16 + 8; x < w; x += 32) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x + 16, y); g.stroke(); } }, [3, 2]);
  const mLeather = std({ map: tuft, roughness: 0.45, envMapIntensity: 0.6 });
  const g = new T.Group(); g.position.set(13, 0, 10.5); g.rotation.y = Math.PI; scene.add(g); g.visible = false;
  box(2.2, 0.42, 0.9, mLeather, 0, 0.3, 0, g); box(2.2, 0.62, 0.22, mLeather, 0, 0.72, -0.36, g);
  [-1.1, 1.1].forEach(x => { box(0.22, 0.55, 0.9, mLeather, x, 0.45, 0, g); const roll = cyl(0.14, 0.14, 0.9, mLeather, x, 0.74, 0, g); roll.rotation.x = Math.PI / 2; });
  [[-1, -0.38], [1, -0.38], [-1, 0.38], [1, 0.38]].forEach(([x, z]) => cyl(0.04, 0.03, 0.1, mBrass, x, 0.05, z, g));
  cyl(0.32, 0.32, 0.03, mMarbleB, 9.8, 0.62, 10.6); cyl(0.03, 0.03, 0.6, mBrass, 9.8, 0.31, 10.6); cyl(0.2, 0.2, 0.02, mBrass, 9.8, 0.01, 10.6);
  const shadeL = new T.Mesh(new T.CylinderGeometry(0.1, 0.17, 0.2, 20, 1, true), lam(0xe8d9b5, { side: T.DoubleSide, emissive: 0x5a3a10 })); shadeL.position.set(9.8, 1.02, 10.6); scene.add(shadeL); cyl(0.015, 0.015, 0.35, mBrass, 9.8, 0.8, 10.6); glow(9.8, 1.0, 10.6, 0.9, 0xffc070);
  obst(13, 10.5, 1.25, 0.55); obst(9.8, 10.6, 0.35, 0.35); }

// ================= exterior: classic bespoke-tailor shopfront & street =================
const mLacq = std({ color: 0x0f3a2c, roughness: 0.32, envMapIntensity: 0.8 });
const mStone = std({ map: marbleTex('#d8d0c0', '#a89c88', 61, [6, 1]), roughness: 0.6 });
const FZ = Z1 + 0.4; // outer face of the front wall
// lacquered cladding on the ground floor, both sides of the door, with panelled stall risers
[-1, 1].forEach(sd => { const x0 = sd * 2.5, x1 = sd * (W / 2 + 0.4), cx = (x0 + x1) / 2, len = Math.abs(x1 - x0);
  box(len, 4.1, 0.08, mLacq, cx, 2.05, FZ + 0.04); });
box(W + 0.8, 0.9, 0.16, mLacq, 0, 4.55, FZ + 0.08);                       // fascia
box(W + 1.0, 0.07, 0.2, mGoldTrim(), 0, 4.08, FZ + 0.12);                 // gold bead under fascia
box(W + 1.1, 0.16, 0.36, mStone, 0, 5.08, FZ + 0.18);                     // stone cornice
box(W + 1.2, 0.08, 0.42, mStone, 0, 5.2, FZ + 0.2);
const texFascia = canvasTex(2048, 128, (g, w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e9c46a'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.font = `bold 64px ${SERIF}`; g.fillText('THE WORKSHOP  ·  BESPOKE OUTFIT TAILORS  ·  EST. 2026', w / 2, h / 2 + 4); });
{ const m = new T.Mesh(new T.PlaneGeometry(22, 1.375), new T.MeshBasicMaterial({ map: texFascia, transparent: true, toneMapped: false })); m.position.set(0, 4.55, FZ + 0.17); scene.add(m); }
// pilasters with gold capitals and black marble plinths
[-18.2, -14.9, -9.3, -2.95, 2.95, 9.3, 14.9, 18.2].forEach(x => { box(0.46, 4.1, 0.22, mLacq, x, 2.05, FZ + 0.11); box(0.58, 0.16, 0.3, mGoldTrim(), x, 4.0, FZ + 0.15); box(0.58, 0.45, 0.3, mMarbleB, x, 0.225, FZ + 0.15); box(0.3, 3.2, 0.03, mGoldTrim(), x, 2.15, FZ + 0.235); });
// door case: marble step, transom plaque, wall lanterns
box(5.4, 0.1, 1.0, mMarbleW, 0, 0.05, FZ + 0.5);
{ const t = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#0f3a2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e9c46a'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#e9c46a'; g.font = `italic 48px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('No. 21 · By appointment', w / 2, h / 2 + 2); });
  const m = new T.Mesh(new T.PlaneGeometry(4.2, 0.79), basic(t)); m.position.set(0, 3.85, FZ + 0.25); scene.add(m); }
function wallLantern(x, y, z) { box(0.06, 0.06, 0.35, mBrass, x, y + 0.25, z + 0.17); const g = new T.Group(); g.position.set(x, y, z + 0.38); scene.add(g);
  box(0.3, 0.04, 0.3, mIron, 0, 0.27, 0, g); box(0.22, 0.4, 0.22, std({ color: 0xffe2a0, emissive: 0xffb050, emissiveIntensity: 1.2, transparent: true, opacity: 0.85 }), 0, 0.05, 0, g);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.025, 0.42, 0.025, mIron, a * 0.11, 0.05, b * 0.11, g)); box(0.16, 0.08, 0.16, mIron, 0, -0.2, 0, g); glow(0, 0.05, 0, 1.3, 0xffc070, g); }
wallLantern(-2.95, 2.7, FZ + 0.22); wallLantern(2.95, 2.7, FZ + 0.22);
warmLight(0, 3.3, FZ + 1.8, 11, 22);
// bay display windows with dressed mannequins
const mVelvetFloor = lam(0x5a0f1a, { roughness: 1 });
const bayBack = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h / 2, w * 0.7); gr.addColorStop(0, '#ffe7b8'); gr.addColorStop(0.55, '#c98a4a'); gr.addColorStop(1, '#3a2010'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const BAYS = [[-12.1, 'suit', '09:00 · Job interview'], [-6.12, 'dress', '21:00 · First date'], [6.12, 'tuxedo', '17:00 · Wedding'], [12.1, 'hoodie', '10:00 · Exam']];
BAYS.forEach(([x, outfit, label]) => {
  const g = new T.Group(); g.position.set(x, 0, FZ); scene.add(g); const BW = 4.9, BD = 1.15;
  box(BW, 0.85, BD, mLacq, 0, 0.425, BD / 2, g); box(BW - 0.5, 0.5, 0.02, mGoldTrim(), 0, 0.45, BD + 0.005, g); box(BW - 0.6, 0.42, 0.03, mLacq, 0, 0.45, BD + 0.012, g);
  box(BW, 0.3, BD + 0.05, mLacq, 0, 3.95, BD / 2, g); box(BW + 0.05, 0.05, BD + 0.1, mGoldTrim(), 0, 3.8, BD / 2, g);
  [-1, 1].forEach(sd => { box(0.12, 3.0, BD, mLacq, sd * (BW / 2 - 0.06), 2.35, BD / 2, g); box(0.08, 3.0, 0.08, mGoldTrim(), sd * (BW / 2 - 0.04), 2.35, BD - 0.02, g); });
  [-0.82, 0.82].forEach(xx => box(0.05, 3.0, 0.05, mGoldTrim(), xx * (BW / 2), 2.35, BD - 0.02, g));
  const back = new T.Mesh(new T.PlaneGeometry(BW - 0.2, 3.0), basic(bayBack)); back.position.set(0, 2.35, 0.02); g.add(back);
  const fl = new T.Mesh(new T.PlaneGeometry(BW - 0.2, BD - 0.05), mVelvetFloor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.855, BD / 2); g.add(fl);
  const glass = new T.Mesh(new T.PlaneGeometry(BW - 0.2, 3.0), std({ color: 0xcfe0ee, transparent: true, opacity: 0.1, roughness: 0.03, metalness: 0.2, envMapIntensity: 1.6, depthWrite: false })); glass.position.set(0, 2.35, BD); g.add(glass);
  const mq = dressedMannequin(outfit); g.add(mq); mq.position.set(0, 0.88, BD * 0.5); mq.rotation.y = x < 0 ? 0.25 : -0.25; cyl(0.3, 0.33, 0.03, mGoldTrim(), 0, 0.87, BD * 0.5, g);
  const card = canvasTex(256, 96, (q, w, h) => { q.fillStyle = '#f5ecd8'; q.fillRect(0, 0, w, h); q.strokeStyle = '#b8892f'; q.lineWidth = 4; q.strokeRect(4, 4, w - 8, h - 8); q.fillStyle = '#3a2a1e'; q.textAlign = 'center'; q.font = `bold 26px ${SERIF}`; q.fillText(OUTFIT_NAME[outfit], w / 2, 40); q.font = `italic 20px ${SERIF}`; q.fillText(label, w / 2, 72); });
  const cm = new T.Mesh(new T.PlaneGeometry(0.62, 0.23), basic(card)); cm.position.set(sd2(x) * 1.4, 1.0, BD - 0.15); cm.rotation.x = -0.4; g.add(cm);
  glow(0, 3.6, BD * 0.5, 1.8, 0xffd59a, g);
  // striped awning with scalloped valance
  const stripe = canvasTex(256, 64, (q, w, h) => { for (let i = 0; i < 16; i++) { q.fillStyle = i % 2 ? '#f1e6cf' : '#0f3a2c'; q.fillRect(i * 16, 0, 16, h); } }, [3, 1]);
  const aw = new T.Mesh(new T.PlaneGeometry(BW + 0.3, 1.9), std({ map: stripe, side: T.DoubleSide, roughness: 0.9 })); aw.position.set(0, 3.42, BD + 0.62); aw.rotation.x = -Math.PI / 2 + 0.62; shade(aw, true); g.add(aw);
  const val = canvasTex(256, 64, (q, w, h) => { for (let i = 0; i < 16; i++) { q.fillStyle = i % 2 ? '#f1e6cf' : '#0f3a2c'; q.beginPath(); q.moveTo(i * 16, 0); q.lineTo(i * 16 + 16, 0); q.lineTo(i * 16 + 16, 36); q.arc(i * 16 + 8, 36, 8, 0, Math.PI); q.fill(); } }, [3, 1]);
  const vm = new T.Mesh(new T.PlaneGeometry(BW + 0.3, 0.3), std({ map: val, transparent: true, alphaTest: 0.5, side: T.DoubleSide })); vm.position.set(0, 2.72, BD + 1.4); g.add(vm);
  obst(x, FZ + BD / 2, BW / 2 + 0.05, BD / 2 + 0.05);
});
function sd2(x) { return x < 0 ? 1 : -1; }

// topiary planters by the door
[-3.45, 3.45].forEach(x => { box(0.62, 0.62, 0.62, mLacq, x, 0.31, FZ + 0.75); box(0.68, 0.05, 0.68, mGoldTrim(), x, 0.63, FZ + 0.75); const ball = sph(0.42, lam(0x2c5a2e, { roughness: 0.95 }), x, 1.15, FZ + 0.75); ball.scale.set(1, 1.05, 1); const b2 = sph(0.28, lam(0x2c5a2e, { roughness: 0.95 }), x, 1.75, FZ + 0.75); obst(x, FZ + 0.75, 0.35, 0.35); });
// red carpet with velvet ropes out of the door
{ const t = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#7a141c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9a54a'; g.lineWidth = 10; g.strokeRect(12, -20, w - 24, h + 40); const r = rng(12); for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(0,0,0,${r() * .12})`; g.fillRect(r() * w, r() * h, 2, 2); } });
  const c = new T.Mesh(new T.PlaneGeometry(2.2, 4.4), std({ map: t, roughness: 1 })); c.rotation.x = -Math.PI / 2; c.position.set(0, 0.012, FZ + 2.6); c.receiveShadow = true; scene.add(c);
  [-1.35, 1.35].forEach(x => { const pts = [FZ + 1.3, FZ + 2.75, FZ + 4.2]; pts.forEach(z => { cyl(0.15, 0.17, 0.04, mBrass, x, 0.02, z, null, 18); cyl(0.025, 0.025, 0.95, mBrass, x, 0.5, z, null, 12); sph(0.05, mBrass, x, 0.99, z); obst(x, z, 0.12, 0.12); });
    for (let i = 0; i < 2; i++) { const cv = new T.QuadraticBezierCurve3(new T.Vector3(x, 0.92, pts[i]), new T.Vector3(x, 0.68, (pts[i] + pts[i + 1]) / 2), new T.Vector3(x, 0.92, pts[i + 1])); const rope = new T.Mesh(new T.TubeGeometry(cv, 16, 0.025, 8, false), mVelvet); shade(rope, true); scene.add(rope); } }); }
// projecting blade sign on the corner
{ const g = new T.Group(); g.position.set(17.4, 5.9, FZ + 0.1); scene.add(g); box(0.06, 0.06, 1.3, mIron, 0, 0.45, 0.65, g);
  const t = canvasTex(256, 320, (q, w, h) => { q.fillStyle = '#0f3a2c'; q.fillRect(0, 0, w, h); q.strokeStyle = '#e9c46a'; q.lineWidth = 8; q.strokeRect(10, 10, w - 20, h - 20); q.fillStyle = '#e9c46a'; q.textAlign = 'center'; q.font = `bold 34px ${SERIF}`; q.fillText('BESPOKE', w / 2, 70); q.font = '120px serif'; q.fillText('✂', w / 2, 210); q.font = `italic 30px ${SERIF}`; q.fillText('The Workshop', w / 2, 280); });
  const p = new T.Mesh(new T.BoxGeometry(0.06, 1.2, 0.95), [basic(t), basic(t), mLacq, mLacq, mLacq, mLacq]); p.position.set(0, -0.2, 0.95); g.add(p); }
// stone pavement with granite kerb
{ const slab = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#8d8a84'; g.fillRect(0, 0, w, h); const r = rng(71); for (let y = 0; y < h; y += 128) for (let x = 0; x < w; x += 128) { const v = 0.85 + r() * 0.25; g.fillStyle = `rgb(${141 * v | 0},${138 * v | 0},${132 * v | 0})`; g.fillRect(x + 2, y + 2, 124, 124); }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${r() * .08})`; g.fillRect(r() * w, r() * h, 2, 2); } }, [14, 2]);
  const pv = new T.Mesh(new T.PlaneGeometry(70, 5.2), std({ map: slab, roughness: 0.55, envMapIntensity: 0.5 })); pv.rotation.x = -Math.PI / 2; pv.position.set(0, 0.008, FZ + 2.6); pv.receiveShadow = true; scene.add(pv);
  box(70, 0.14, 0.3, mStone, 0, 0.05, FZ + 5.3); }
// gas street lamps along the kerb
function gasLamp(x, z, light) { const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
  cyl(0.16, 0.2, 0.5, mIron, 0, 0.25, 0, g, 12); cyl(0.06, 0.09, 3.2, mIron, 0, 2.0, 0, g, 12); sph(0.1, mIron, 0, 3.62, 0, g); box(0.5, 0.05, 0.05, mIron, 0, 3.4, 0, g);
  box(0.3, 0.06, 0.3, mIron, 0, 3.7, 0, g); box(0.24, 0.45, 0.24, std({ color: 0xfff0c8, emissive: 0xffc060, emissiveIntensity: 1.4, transparent: true, opacity: 0.9 }), 0, 3.96, 0, g);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.025, 0.48, 0.025, mIron, a * 0.12, 3.96, b * 0.12, g)); const cap = new T.Mesh(new T.ConeGeometry(0.26, 0.25, 4), mIron); cap.position.y = 4.32; cap.rotation.y = Math.PI / 4; g.add(cap);
  glow(0, 3.96, 0, 2.4, 0xffc070, g); if (light) warmLight(x, 3.9, z, 12, 18); obst(x, z, 0.2, 0.2); }
gasLamp(-5, FZ + 4.9, false); gasLamp(5, FZ + 4.9, false); gasLamp(-15, FZ + 4.9, false); gasLamp(15, FZ + 4.9, false);
// benches on the pavement
[-10.5, 10.5].forEach(x => { const g = new T.Group(); g.position.set(x, 0, FZ + 4.4); scene.add(g); box(2, 0.08, 0.5, mDoor, 0, 0.48, 0, g); box(2, 0.5, 0.06, mDoor, 0, 0.78, -0.24, g); [-0.85, 0.85].forEach(lx => box(0.08, 0.48, 0.45, mIron, lx, 0.24, 0, g)); obst(x, FZ + 4.4, 1.05, 0.3); });
// round linden trees across the street
{ const mLeafT = lam(0x24452a, { roughness: 0.95 }), mTrunk = woodMat(1, 2, 0x5a3a22); [[-20, 24], [20, 24], [-28, 15], [28, 15], [-8, 33], [9, 33]].forEach(([x, z], i) => { cyl(0.18, 0.26, 2.2, mTrunk, x, 1.1, z); const r = rng(i + 3); for (let k = 0; k < 5; k++) sph(1.2 + r() * 0.6, mLeafT, x + (r() - .5) * 1.4, 3.2 + r() * 1.4, z + (r() - .5) * 1.4); }); }
// neighbouring buildings (a proper street) with lit windows
function facadeTex(base, seed, cols, rows) { return canvasTex(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(seed); const cw = w / cols, rh = h / rows;
  for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) { const x = c * cw + cw * 0.22, y = rr * rh + rh * 0.18, ww = cw * 0.56, hh = rh * 0.62; const lit = r() < 0.45;
    g.fillStyle = lit ? (r() < .5 ? '#ffcf7a' : '#ffe2a8') : '#1b2230'; g.fillRect(x, y, ww, hh); g.strokeStyle = 'rgba(240,230,210,.8)'; g.lineWidth = 3; g.strokeRect(x, y, ww, hh); g.beginPath(); g.moveTo(x + ww / 2, y); g.lineTo(x + ww / 2, y + hh); g.moveTo(x, y + hh / 2); g.lineTo(x + ww, y + hh / 2); g.stroke();
    g.fillStyle = 'rgba(240,230,210,.7)'; g.fillRect(x - 4, y + hh, ww + 8, 6); } }); }
function building(x0, x1, z0, z1, hgt, base, seed) { const w = x1 - x0, d = z1 - z0; const ft = facadeTex(base, seed, Math.max(2, Math.round(w / 3)), Math.max(2, Math.round(hgt / 3)));
  const front = std({ map: ft, emissiveMap: ft, emissive: 0x6a5a40, roughness: 0.85 }); const side = lam(new T.Color(base).multiplyScalar(0.7)); const mats = [side, side, lam(0x1a1714), side, front, front];
  const b = box(w, hgt, d, mats, (x0 + x1) / 2, hgt / 2, (z0 + z1) / 2); b.castShadow = false; box(w + 0.3, 0.3, d + 0.3, mStone, (x0 + x1) / 2, hgt + 0.15, (z0 + z1) / 2); }
building(-46, -18.6, -14, FZ - 0.05, 9.5, '#6b5444', 81); building(18.6, 46, -14, FZ - 0.05, 8.5, '#7a7066', 82);
building(-46, -20, Z1 + 44, Z1 + 54, 11, '#5e4a3c', 83); building(-20, -2, Z1 + 44, Z1 + 54, 9, '#7a6a5a', 84); building(-2, 16, Z1 + 44, Z1 + 54, 12, '#6b5a4c', 85); building(16, 46, Z1 + 44, Z1 + 54, 10, '#5a5048', 86);

// ================= realistic 3D props (Khronos glTF sample assets) =================
const PROP_INFO = {
  shoe: { title: 'Oxford sneaker · 3 colourways', credit: '© 2021 Shopify · CC BY 4.0' },
  sofa: { title: 'Glam velvet sofa', credit: '© 2021 Wayfair, LLC · CC BY 4.0' },
  damask: { title: 'Damask armchair', credit: '© 2021 Wayfair · CC BY 4.0' },
  sheen: { title: 'Fabric armchair', credit: 'Eric Chadwick / Wayfair · CC0' },
  corset: { title: 'Photoscanned corset', credit: 'Microsoft / UX3D · CC0' },
};
const shoeState = { gltf: null, variants: [], i: 0, root: null };
function placeModel(key, o) {
  const src = D.models && D.models[key]; if (!src || !window.THREE_GLTFLoader) return;
  try {
    new window.THREE_GLTFLoader().load(src, (gltf) => {
      const root = gltf.scene; const box3 = new T.Box3().setFromObject(root); const size = new T.Vector3(); box3.getSize(size);
      const sc = o.fit ? o.fit / Math.max(size.x, size.y, size.z) : (o.scale || 1); root.scale.setScalar(sc);
      const b2 = new T.Box3().setFromObject(root); const c = new T.Vector3(); b2.getCenter(c);
      const holder = new T.Group(); holder.position.set(o.pos[0], o.pos[1], o.pos[2]); holder.rotation.y = o.rot || 0; scene.add(holder);
      root.position.sub(new T.Vector3(c.x, b2.min.y, c.z)); holder.add(lite(root));
      root.traverse(m => { if (m.isMesh) { const ga = m.geometry.attributes; if (ga.uv) { ['uv1', 'uv2', 'uv3'].forEach(k => { if (!ga[k]) m.geometry.setAttribute(k, ga.uv); }); } m.castShadow = true; m.receiveShadow = true; if (m.material) { (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => { if ('envMapIntensity' in mt) mt.envMapIntensity = 0.7; }); } } });
      const hit = new T.Mesh(new T.BoxGeometry(size.x * sc, size.y * sc, size.z * sc), new T.MeshBasicMaterial({ visible: false })); hit.position.y = size.y * sc / 2; holder.add(hit);
      register(hit, key === 'shoe' ? 'shoe' : 'prop', { key }, 7);
      if (o.obst) obst(o.pos[0], o.pos[2], o.obst[0], o.obst[1]);
      if (key === 'shoe') { shoeState.gltf = gltf; shoeState.root = root; const ext = gltf.userData && gltf.userData.gltfExtensions && gltf.userData.gltfExtensions.KHR_materials_variants; shoeState.variants = ext ? ext.variants.map(v => v.name) : []; }
    }, undefined, () => {});
  } catch (e) { }
}
function shoeVariant(i) {
  const st = shoeState; if (!st.gltf || !st.variants.length) return; st.i = (i + st.variants.length) % st.variants.length; const parser = st.gltf.parser;
  st.root.traverse(async (o) => { if (!o.isMesh || !o.userData.gltfExtensions) return; const def = o.userData.gltfExtensions.KHR_materials_variants; if (!def) return;
    if (!o.userData.originalMaterial) o.userData.originalMaterial = o.material; const mapping = def.mappings.find(m => m.variants.includes(st.i));
    if (mapping) { o.material = await parser.getDependency('material', mapping.material); parser.assignFinalMaterial(o); } else o.material = o.userData.originalMaterial; });
  toast(`Colourway: ${st.variants[st.i]}`, 2.2);
}
// shoe on a marble plinth with a glass dome
{ const x = -6.8, z = 9.6; cyl(0.32, 0.36, 0.95, mMarbleB, x, 0.475, z, null, 32); cyl(0.36, 0.36, 0.04, mGoldF, x, 0.97, z, null, 32);
  const dome = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.5, 32, 1, true), std({ color: 0xdfeaf2, transparent: true, opacity: 0.12, roughness: 0.03, metalness: 0.1, envMapIntensity: 1.6, depthWrite: false })); dome.position.set(x, 1.24, z); scene.add(dome);
  const cap = new T.Mesh(new T.CircleGeometry(0.3, 32), std({ color: 0xdfeaf2, transparent: true, opacity: 0.12, depthWrite: false })); cap.rotation.x = -Math.PI / 2; cap.position.set(x, 1.49, z); scene.add(cap);
  const plq = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#c9a046'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1e16'; g.textAlign = 'center'; g.font = `italic 22px ${SERIF}`; g.fillText('Click to change the colourway', w / 2, 40); });
  const pm = new T.Mesh(new T.PlaneGeometry(0.42, 0.105), basic(plq)); pm.position.set(x, 0.8, z + 0.365); scene.add(pm);
  placeModel('shoe', { pos: [x, 0.99, z], rot: 0.6, fit: 0.42, obst: [0.4, 0.4] }); }
placeModel('sofa', { pos: [13, 0, 10.55], rot: Math.PI, scale: 1 });
placeModel('damask', { pos: [15.6, 0, 9.4], rot: -Math.PI * 0.75, scale: 1, obst: [0.45, 0.45] });
placeModel('sheen', { pos: [-11.55, 0.0, -8.9], rot: Math.PI / 2, scale: 1, obst: [0.45, 0.45] });
// photoscanned corset on a tailor's dress-form stand at the bench
{ const x = -13, z = 5.6; cyl(0.25, 0.25, 0.03, mIron, x, 0.015, z); cyl(0.022, 0.022, 1.0, mBrass, x, 0.5, z);
  placeModel('corset', { pos: [x, 0.95, z], rot: 0.5, fit: 0.62 }); }

// ================= velvet drapes =================
const mVelvetDrape = fabricMat(0x5e0d1a, 'fleece', { rep: [3, 6] });
function drape(w, h, folds, tie) { return new T.Mesh(surf(Math.max(24, folds * 10), 24, (u, t) => {
    const g = tie ? 1 - 0.5 * Math.exp(-Math.pow((t - 0.42) / 0.13, 2)) : 1; const x = (u - 0.5) * w * g + (tie ? tie * (1 - g) * w * 0.5 : 0);
    const amp = 0.055 * (0.7 + 0.3 * (1 - t)) * (tie ? 0.8 + 0.6 * (1 - g) : 1); return [x, (t - 1) * h, Math.sin(u * folds * Math.PI * 2) * amp]; }), mVelvetDrape); }
function drapePair(cx, cz, ry, span, h, top) { const g = new T.Group(); g.position.set(cx, top, cz); g.rotation.y = ry; scene.add(g);
  const rod = cyl(0.025, 0.025, span + 0.6, mBrass, 0, 0.05, 0, g); rod.rotation.z = Math.PI / 2; [-1, 1].forEach(sd => sph(0.06, mBrass, sd * (span / 2 + 0.3), 0.05, 0, g));
  [-1, 1].forEach(sd => { const d = drape(1.25, h, 7, -sd); d.position.set(sd * (span / 2 - 0.5), 0, 0.04); d.castShadow = true; d.receiveShadow = true; g.add(d);
    const tb = new T.Mesh(new T.TorusGeometry(0.1, 0.018, 8, 20), mGoldTrim()); tb.position.set(sd * (span / 2 - 0.5) + sd * 0.28, -h * 0.58, 0.1); tb.rotation.x = Math.PI / 2; g.add(tb);
    const tas = new T.Mesh(new T.ConeGeometry(0.035, 0.16, 12), mGoldTrim()); tas.position.set(sd * (span / 2 - 0.5) + sd * 0.4, -h * 0.66, 0.12); g.add(tas); });
  return g; }
drapePair(FIT.x - 2.5, FIT.z, Math.PI / 2, 4.9, 4.4, 4.75);
drapePair(0, Z1 - 0.18, Math.PI, 6.4, 5.5, 5.6);

// ================= more real props =================
Object.assign(PROP_INFO, {
  vase: { title: 'Glass vase with flowers', credit: 'Public domain · CC0' }, candle: { title: 'Hurricane candle holder', credit: 'Wayfair, LLC · CC BY 4.0' },
  plant: { title: 'Indoor plant', credit: 'Darmstadt Graphics Group · CC BY 4.0' }, pouf: { title: 'Silk pouf', credit: '© 2023 Wayfair, LLC · CC BY 4.0' },
  leather: { title: 'Wood & leather sofa', credit: 'Darmstadt Graphics Group · CC BY 4.0' },
});
placeModel('vase', { pos: [-11.1, 1.01, 4.75], fit: 0.5 });
placeModel('candle', { pos: [10.05, 0.635, 10.78], fit: 0.3 });
placeModel('plant', { pos: [-17.0, 0, -11.25], fit: 1.7, obst: [0.4, 0.4] });
placeModel('plant', { pos: [17.0, 0, -11.25], fit: 1.7, obst: [0.4, 0.4] });
placeModel('pouf', { pos: [-11.3, 0, -3.95], scale: 1, obst: [0.4, 0.4] });
placeModel('leather', { pos: [-13.7, 0, -1.6], rot: -Math.PI / 2, scale: 1, obst: [0.55, 1.15] });

// ================= realistic tailors (Ready Player Me gentleman, posed by hand) =================
const TAILOR_TINT = { 'The Master': 0x8a4a58, 'The Apprentice': 0xc8905a, 'The Lookout': 0x6f9a7e, 'The Fabric Hunter': 0x7f8fb0 };
function realTailors() {
  const X = window.THREE_X, src = D.models && D.models.gent; if (!X || !src) return;
  try { new window.THREE_GLTFLoader().load(src, (gltf) => {
    npcs.forEach((a, i) => {
      const o = X.SkeletonUtils.clone(gltf.scene); const bones = {};
      o.traverse(m => { if (m.isBone) bones[m.name] = m; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
        if (/Outfit_Top/.test(m.name)) { m.material = m.material.clone(); m.material.color.setHex(TAILOR_TINT[a.userData.npc.name] || 0xffffff); }
         } });
      Object.values(bones).forEach(b => { b.userData.rest = b.quaternion.clone(); });
      const sc = 1.82 / 1.87; o.scale.setScalar(sc); a.add(o);
      a.children.forEach(c => { if (c !== o && !c.isSprite && !(c.isMesh && c.material && c.material.visible === false)) c.visible = false; });
      lite(o); a.userData.real = { o, bones };
    });
  }); } catch (e) { }
}
const _q = new T.Quaternion(), _e = new T.Euler();
function poseBone(b, x, y, z) { if (!b) return; _e.set(x, y, z); _q.setFromEuler(_e); b.quaternion.copy(b.userData.rest).multiply(_q); }
function animateRealTailor(a, t) {
  const r = a.userData.real; if (!r) return; const B = r.bones, u = a.userData, k = a.id * 0.7;
  const waving = u.emote === 'wave' && u.emoteT > 0;
  poseBone(B.LeftArm, 0.95, 0, 0); poseBone(B.LeftForeArm, 0, 0, 0.15);
  if (waving) { poseBone(B.RightArm, -1.6, 0.2, 0); poseBone(B.RightForeArm, 0, 0, -0.9 + Math.sin(t * 12) * 0.45); }
  else { poseBone(B.RightArm, 0.95, 0, 0); poseBone(B.RightForeArm, 0, 0, -0.15); }
  poseBone(B.Spine1, Math.sin(t * 1.6 + k) * 0.015, 0, 0); poseBone(B.Spine2, Math.sin(t * 1.6 + k) * 0.02, 0, 0);
  poseBone(B.Head, Math.sin(t * 0.5 + k) * 0.05, Math.sin(t * 0.35 + k) * 0.25, 0);
}
realTailors();

// ================= audio =================
let actx = null;
function ensureAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } }
function tone(f, t0, dur, type) { if (!actx) return; const o = actx.createOscillator(), g = actx.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, actx.currentTime + t0); g.gain.exponentialRampToValueAtTime(0.16, actx.currentTime + t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t0 + dur); o.connect(g).connect(actx.destination); o.start(actx.currentTime + t0); o.stop(actx.currentTime + t0 + dur + 0.05); }
const chime = () => { tone(988, 0, .25); tone(1319, .08, .35); };
const fanfare = () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .11, .5, 'triangle'));
const click = () => tone(660, 0, .08, 'square');
const pop = () => tone(880, 0, .06, 'sine');

// ================= UI =================
const ui = { toastT: 0 };
function toast(msg, secs) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); ui.toastT = secs || 3; }
const viewer = $('viewer'); let viewerOpen = false;
function openViewer(src, html) { const img = $('vimg'); if (src) { img.src = src; img.style.display = ''; } else img.style.display = 'none'; $('vtxt').innerHTML = html || ''; viewer.classList.remove('hidden'); viewerOpen = true; if (document.pointerLockElement) document.exitPointerLock(); }
function closeViewer() { viewer.classList.add('hidden'); viewerOpen = false; }
viewer.addEventListener('click', () => { closeViewer(); lock(); });
function chatLine(html, sys) { const log = $('chatlog'); const d = document.createElement('div'); if (sys) d.className = 'sys'; d.innerHTML = html; log.appendChild(d); while (log.children.length > 7) log.removeChild(log.firstChild); setTimeout(() => d.classList.add('old'), 12000); }
// NEEDLE_MOVE_MS: every 30 s each needle jumps to another hiding place (inside and outside). The places come from the clock,
// so every laptop and phone sees the same ones without asking the server.
const NEEDLE_MOVE_MS = 30000; let needleSlot = -1, needleSpots = null;
function buildNeedleSpots() {
  const out = needles.map(n => [n.x, n.z]); const free = (x, z) => [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].every(([a, b]) => !blocked(x + a, z + b)) && Math.hypot(x - DROP.x, z - DROP.z) > 2.2 && Math.hypot(x - FIT.x, z - FIT.z) > 1.6;
  for (let x = -15; x <= 15; x += 3) for (let z = -10; z <= 10; z += 2.5) if (free(x, z)) out.push([x, z]);
  for (let x = -24; x <= 24; x += 6) for (let z = 16; z <= 30; z += 4.5) if (free(x, z)) out.push([x, z]);
  return out;
}
function placeNeedles(slot) {
  if (!needleSpots) needleSpots = buildNeedleSpots(); const idx = needleSpots.map((_, i) => i), r = rng(slot * 7919 + 13);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  needles.forEach((n, i) => { const [x, z] = needleSpots[idx[i % idx.length]]; n.x = x; n.z = z; n.g.position.x = x; n.g.position.z = z; });
}
function moveNeedles() { const slot = Math.floor(Date.now() / NEEDLE_MOVE_MS); if (slot === needleSlot) return; const first = needleSlot < 0; needleSlot = slot; placeNeedles(slot);
  if (!first && found < 5 && startEl.classList.contains('hidden')) toast('The golden needles have moved! Keep looking.', 2.2); }
function updateNeedles() { $('ncount').textContent = `${found}/5`; drawDropSign(); }

// ================= shared world actions =================
const MP = { on: false, id: null, name: '', color: 'd9a54a', hat: 'cap', seq: 0, busy: false, last: 0, host: false, lan: '', players: new Map(), joinedAt: 0 };
function act(payload) { if (!MP.on) return; post('/api/act', Object.assign({ id: MP.id }, payload)).then(r => { if (r && r.world) applyWorld(r.world); }).catch(() => {}); }
function setFit(ev, we, what, remote) { const changed = ev !== fit.ev || we !== fit.we; fit.ev = ev; fit.we = we; if (changed) dress(); if (!remote) act({ type: 'fit', ev, we, what }); }
function interact(mesh) {
  const ia = mesh.userData.ia; if (!ia) return;
  switch (ia.kind) {
    case 'frame': openViewer(ia.data.src, `<h2>${esc(ia.data.title)}</h2>${esc(ia.data.caption)}`); break;
    case 'panel': { const p = ia.data; openViewer(null, `<div class="tier">${esc(p.kicker || '')}</div><h2>${esc(p.title)}</h2><ul>${p.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul><p><i>${esc(p.footer || '')}</i></p>`); break; }
    case 'team': { const { t, tex } = ia.data; openViewer(tex.userData.canvas.toDataURL('image/jpeg', 0.9), `<h2>${esc(t.name)}</h2>${esc(t.role || '')}`); break; }
    case 'card': { const c = ia.data; openViewer(c.src, `<div class="tier">${esc(c.tier)}</div><h2>${esc(c.name)}</h2>${esc(c.traits || '')}`); break; }
    case 'npc': { const { n, a } = ia.data; say(a, n.line, 6); emote(a, 'wave'); pop(); toast(`${n.name}: “${n.line}”`, 5); break; }
    case 'calendar': setFit((fit.ev + 1) % D.events.length, fit.we, 'event'); click(); { const e = D.events[fit.ev]; toast(`${e.label} → ${outfitName(e)} ready. “${e.note}”`); } break;
    case 'window': setFit(fit.ev, (fit.we + 1) % D.weather.length, 'weather'); click(); toast(D.weather[fit.we].note); break;
    case 'needle': collect(ia.data.i); break;
    case 'shoe': shoeVariant(shoeState.i + 1); break;
    case 'prop': { const pi = PROP_INFO[ia.data.key] || {}; openViewer(null, `<div class="tier">Real 3D model</div><h2>${esc(pi.title || '')}</h2><p>${esc(pi.credit || '')}</p><p style="font-size:14px;opacity:.75">From the Khronos glTF Sample Assets</p>`); break; }
    case 'drop': if (dropState === 'locked') toast(`Find the 5 golden needles first (${found}/5).`); else if (dropState === 'ready') { openDrop(); act({ type: 'drop' }); } else showDrop(); break;
  }
}
function collect(i, remoteName) {
  const n = needles[i]; if (n.taken) return; n.taken = true; n.g.visible = false; found = needles.filter(q => q.taken).length; updateNeedles();
  if (!remoteName) { chime(); act({ type: 'needle', i }); }
  if (found >= 5 && dropState === 'locked') { dropState = 'ready'; drawDropSign(); fanfare(); toast('All 5 golden needles found! The drop is unlocked: go to the pedestal in the centre.', 5); }
  else if (!remoteName) toast(`Golden needle ${found}/5 found!`, 2.2);
}
function openDrop() { if (dropState === 'open') return; pickPrize(); dropState = 'open'; dropAnim = 0.0001; mystery.visible = false; prize.visible = true; burst(); fanfare(); drawDropSign(); setTimeout(showDrop, 1400); }
function showDrop() { openViewer(null, `<div class="tier">Drop unlocked</div><h2>${esc(D.drop.title)}</h2><p>${esc(D.drop.text)}</p>${prizeKey && WATCH_INFO[prizeKey] ? `<p><b>You got the ${esc(WATCH_INFO[prizeKey])}</b></p>` : ''}<p><i>On the back: “${esc(D.drop.back)}”</i></p>`); }
function resetLocal() { needles.forEach(n => { n.taken = false; n.g.visible = true; }); found = 0; dropState = 'locked'; dropAnim = 0; glass.position.y = 1.62; mystery.visible = true; prize.visible = false; updateNeedles(); }
function applyWorld(w) {
  if (w.ev !== fit.ev || w.we !== fit.we) setFit(w.ev, w.we, '', true);
  w.needles.forEach((who, i) => { if (who && !needles[i].taken) collect(i, who); });
  if (w.drop === 'open' && dropState !== 'open') { dropState = 'ready'; openDrop(); }
  const sc = $('score'); if (w.scores && w.scores.length) { sc.style.display = 'block'; $('scorelist').innerHTML = w.scores.map(([n, c], i) => `${i === 0 ? '🏆' : '·'} ${esc(n)} <b style="color:var(--gold2)">${c}</b>`).join('<br>'); } else sc.style.display = 'none';
}

// ================= player / controls =================
const player = { pos: new T.Vector3(0, 1.7, 27), yaw: 0, pitch: 0.08, vy: 0, jumpY: 0 };
const keys = {}; let locked = false, dragLook = IS_TOUCH, dragging = false, lastX = 0, lastY = 0, thirdPerson = false, chatting = false;
const startEl = $('start');
function lock() { ensureAudio(); if (IS_TOUCH) { startEl.classList.add('hidden'); return; } const el = renderer.domElement; if (el.requestPointerLock) { try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => { dragLook = true; }); } catch (e) { dragLook = true; } } else dragLook = true; startEl.classList.add('hidden'); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; if (!locked && !viewerOpen && !tour.on && !dragLook && !chatting && $('qr').classList.contains('hidden')) startEl.classList.remove('hidden'); });
document.addEventListener('pointerlockerror', () => { dragLook = true; startEl.classList.add('hidden'); });
document.addEventListener('mousemove', (e) => {
  if (locked) { player.yaw -= e.movementX * 0.0022; player.pitch -= e.movementY * 0.0022; }
  else if (dragLook && dragging) { player.yaw -= (e.clientX - lastX) * 0.004; player.pitch -= (e.clientY - lastY) * 0.004; lastX = e.clientX; lastY = e.clientY; }
  player.pitch = Math.max(-1.3, Math.min(1.3, player.pitch));
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (viewerOpen || IS_TOUCH) return;
  if (locked) { if (target) interact(target); return; }
  if (dragLook) { dragging = true; lastX = e.clientX; lastY = e.clientY; renderer.domElement._downAt = [e.clientX, e.clientY]; }
});
window.addEventListener('mouseup', (e) => { if (dragLook && dragging && !IS_TOUCH) { dragging = false; const d = renderer.domElement._downAt; if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 5) { const t = pick(e.clientX, e.clientY); if (t) interact(t); } } });
function doEmote(name) { emote(me, name); if (name === 'jump' && player.jumpY === 0) player.vy = 4.2; act({ type: 'emote', emote: name }); }
function openChat() { if (!MP.on) { toast('Chat works when everyone joins through server.py (multiplayer).', 3.5); return; } chatting = true; document.body.classList.add('chatting'); $('chatbox').style.display = 'block'; if (document.pointerLockElement) document.exitPointerLock(); setTimeout(() => $('chatin').focus(), 30); }
function closeChat(send) { const inp = $('chatin'); const txt = inp.value.trim(); if (send && txt) { act({ type: 'chat', text: txt }); say(me, txt, 6); } inp.value = ''; inp.blur(); chatting = false; document.body.classList.remove('chatting'); $('chatbox').style.display = 'none'; if (!IS_TOUCH) lock(); }
$('chatin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') closeChat(true); if (e.key === 'Escape') closeChat(false); });
window.addEventListener('keydown', (e) => {
  if (chatting) return;
  const k = e.key.toLowerCase(); keys[k] = true;
  if (!$('qr').classList.contains('hidden')) { if (k === 'j' || k === 'escape') toggleQR(); return; }
  if (viewerOpen) { if (k === 'escape' || k === 'e' || k === ' ') { closeViewer(); lock(); } return; }
  if (!startEl.classList.contains('hidden')) { if (k === 'enter') $('gobtn').click(); return; }
  if (k === 'enter') { e.preventDefault(); openChat(); return; }
  if (k === 'e' && target) interact(target);
  if (k === 't') { tour.on ? endTour() : startTour(); }
  if (tour.on) { if (k === ' ' || k === 'arrowright' || k === 'n') { e.preventDefault(); goStation(tour.i + 1); } if (k === 'arrowleft' || k === 'b') goStation(tour.i - 1); if (k === 'escape') endTour(); return; }
  if (/^[1-8]$/.test(k)) teleport(+k - 1);
  if (k === 'h') { const h = $('hint'); h.style.display = h.style.display === 'none' ? '' : 'none'; }
  if (k === 'v') thirdPerson = !thirdPerson;
  if (k === 'q') doEmote('wave'); if (k === 'f') doEmote('dance'); if (k === 'g') doEmote('heart'); if (k === ' ') { e.preventDefault(); doEmote('jump'); }
  if (k === 'j') toggleQR();
  if (k === 'p') { const pe = $('perf'); pe.style.display = pe.style.display === 'none' ? 'block' : 'none'; }
  if (k === 'r' && e.shiftKey && MP.on && MP.host) { act({ type: 'reset' }); toast('Needle hunt reset for everyone.'); }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// touch controls
const joy = { x: 0, y: 0, id: null };
if (IS_TOUCH) {
  const base = $('joy'), knob = $('knob'); let lookId = null, tapStart = null;
  base.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; joy.id = t.identifier; }, { passive: false });
  window.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { const r = base.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2); const L = Math.hypot(dx, dy), M = 50; if (L > M) { dx *= M / L; dy *= M / L; } joy.x = dx / M; joy.y = dy / M; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    if (t.identifier === lookId) { player.yaw -= (t.clientX - lastX) * 0.006; player.pitch = Math.max(-1.3, Math.min(1.3, player.pitch - (t.clientY - lastY) * 0.006)); lastX = t.clientX; lastY = t.clientY; if (tapStart && Math.hypot(t.clientX - tapStart[0], t.clientY - tapStart[1]) > 8) tapStart = null; }
  } }, { passive: false });
  renderer.domElement.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (lookId === null) { lookId = t.identifier; lastX = t.clientX; lastY = t.clientY; tapStart = [t.clientX, t.clientY, performance.now()]; } }, { passive: true });
  window.addEventListener('touchend', (e) => { for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; }
    if (t.identifier === lookId) { lookId = null; if (tapStart && performance.now() - tapStart[2] < 350 && !viewerOpen) { const hit = pick(t.clientX, t.clientY); if (hit) interact(hit); } tapStart = null; }
  } });
  $('tb-chat').addEventListener('click', openChat);
  $('tb-emote').addEventListener('click', () => $('emotebar').classList.toggle('on'));
  $('emotebar').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { doEmote(b.dataset.e); $('emotebar').classList.remove('on'); }));
  $('tb-cam').addEventListener('click', () => { thirdPerson = !thirdPerson; });
  $('tb-tour').addEventListener('click', () => { tour.on ? endTour() : startTour(); });
  $('subs').style.pointerEvents = 'auto'; $('subs').addEventListener('click', () => goStation(tour.i + 1));
}

function blocked(x, z) {
  const r = 0.3; const inside = z < Z1 + 0.25;
  if (inside) { if (x < X0 + r || x > X1 - r || z < Z0 + r) return true; if (z > Z1 - r && Math.abs(x) > DOOR - r) return true; }
  else { if (x < -32 || x > 32 || z > 42) return true; if (z < Z1 + 0.4 + r && Math.abs(x) > DOOR - r) return true; }
  for (const o of obstacles) if (x > o[0] - r && x < o[2] + r && z > o[1] - r && z < o[3] + r) return true;
  return false;
}

// ================= tour =================
const STATIONS = {
  outside: { p: [0, 1.7, 26], l: [0, 4.2, 12] }, entrance: { p: [10.2, 1.8, 8.0], l: [10.2, 2.65, 12] },
  avenue: { p: [0, 1.75, 10.5], l: [0, 1.6, -2] }, story: { p: [-12.2, 1.75, 2.2], l: [-18, 2.4, 2.2] },
  team: { p: [0, 1.75, -5.6], l: [0, 2.3, -12] }, fitting: { p: [-4.6, 1.65, -6], l: [-9.5, 1.25, -6] },
  gallery: { p: [8.2, 1.9, 0], l: [18, 2.9, 0] }, drop: { p: [0, 1.85, 0.6], l: [0, 1.3, -3.2] },
};
const tour = { on: false, i: 0, anim: null };
const STATION_LIST = D.tour.map(s => s.id).filter(id => STATIONS[id]);
function lookAngles(p, l) { const dx = l[0] - p[0], dy = l[1] - p[1], dz = l[2] - p[2]; return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; }
let camYOverride = null;
function teleport(i) { const id = STATION_LIST[i]; if (!id) return; const s = STATIONS[id]; const a = lookAngles(s.p, s.l); player.pos.set(s.p[0], 1.7, s.p[2]); player.yaw = a.yaw; player.pitch = a.pitch; camYOverride = s.p[1]; }
function goStation(i) {
  if (i < 0) i = 0; if (i >= STATION_LIST.length) { endTour(); return; } tour.i = i;
  const id = STATION_LIST[i], s = STATIONS[id], meta = D.tour.find(t => t.id === id); const a = lookAngles(s.p, s.l);
  let dyaw = a.yaw - player.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  tour.anim = { t: 0, dur: 2.2, from: { p: camera.position.clone(), yaw: player.yaw, pitch: player.pitch }, to: { p: new T.Vector3(...s.p), yaw: player.yaw + dyaw, pitch: a.pitch } };
  const sub = $('subs'); sub.querySelector('h3').textContent = `${i + 1}/${STATION_LIST.length} · ${meta.title}`; sub.querySelector('p').textContent = meta.text; sub.style.display = 'block';
}
function startTour() { tour.on = true; thirdPerson = false; startEl.classList.add('hidden'); if (document.pointerLockElement) document.exitPointerLock(); $('hint').style.display = 'none'; goStation(0); }
function endTour() { tour.on = false; tour.anim = null; $('subs').style.display = 'none'; $('hint').style.display = ''; player.pos.set(camera.position.x, 1.7, camera.position.z); camYOverride = null; if (!dragLook) startEl.classList.remove('hidden'); }

// ================= picking =================
const ray = new T.Raycaster(); let target = null; const center = new T.Vector2(0, 0);
function pick(cx, cy) { const v = new T.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(v, camera); const hits = ray.intersectObjects(interactives, false); for (const h of hits) { if (h.object.parent && !h.object.parent.visible) continue; if (h.distance <= h.object.userData.ia.dist + (thirdPerson ? 3 : 0)) return h.object; } return null; }
const PROMPT = { shoe: 'change the colourway', prop: 'see the model', frame: 'view', panel: 'read', team: 'meet', card: 'inspect card', calendar: 'change the event', window: 'change the weather', needle: 'collect golden needle', drop: 'open the drop', npc: 'talk to' };
function updateTarget() {
  target = IS_TOUCH ? null : pick(innerWidth / 2, innerHeight / 2);
  const pr = $('prompt'), cr = $('cross');
  if (target && !tour.on && !viewerOpen) { const ia = target.userData.ia; let label = PROMPT[ia.kind]; if (ia.kind === 'frame') label += ' · ' + ia.data.title; if (ia.kind === 'card') label += ' · ' + ia.data.name; if (ia.kind === 'team') label += ' · ' + ia.data.t.name; if (ia.kind === 'npc') label += ' ' + ia.data.n.name;
    pr.innerHTML = `<kbd>Click / E</kbd>${esc(label)}`; pr.style.display = 'block'; cr.classList.add('hot'); }
  else { pr.style.display = 'none'; cr.classList.remove('hot'); }
}

// ================= me (own avatar, visible in 3rd person) =================
MP.skin = 1; MP.body = 'm';
let me = makeAvatar({ id: 0, color: MP.color, hat: MP.hat, skin: MP.skin, body: MP.body }); me.visible = false; scene.add(me);
function rebuildMe() { scene.remove(me); me = makeAvatar({ id: 7, color: MP.color, hat: MP.hat, skin: MP.skin, body: MP.body, name: MP.on ? MP.name : '' }); me.visible = false; scene.add(me); }

// ================= networking =================
function post(url, body) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()); }
function join(attempt) {
  attempt = attempt || 1; MP.wantJoin = true;
  return post('/api/join', { name: MP.name, color: MP.color, hat: MP.hat, skin: MP.skin, body: MP.body }).then(r => {
    if (r.error) { toast(r.error, 4); MP.wantJoin = false; return; }
    MP.id = r.id; MP.name = r.name; MP.seq = r.seq || 0; MP.on = true; MP.wantJoin = false; MP.joinedAt = Date.now() / 1000; rebuildMe();
    $('online').style.display = 'block'; chatLine(`You joined as <b>${esc(MP.name)}</b>. Press Enter to chat.`, true);
  }).catch(() => {
    // slow first connection (tunnel, tablet): keep trying instead of falling back to solo
    if (attempt === 2) toast('Connecting to the Workshop\u2026', 3);
    setTimeout(() => { if (!MP.on) join(attempt + 1); }, Math.min(5000, 1000 * attempt));
  });
}
function remoteAvatar(p) {
  let r = MP.players.get(p.id);
  const sig = p.color + p.hat + p.name + (p.skin || 0) + (p.body || 'm'); if (!r || r.sig !== sig) { if (r) scene.remove(r.av); const av = makeAvatar({ id: p.id, color: p.color, hat: p.hat, skin: p.skin || 0, body: p.body || 'm', name: p.name }); av.position.set(p.x, 0, p.z); scene.add(av); r = { av, sig, eseq: p.eseq, tx: p.x, tz: p.z, ty: 0, tyaw: p.yaw }; MP.players.set(p.id, r); }
  r.tx = p.x; r.tz = p.z; r.ty = Math.max(0, p.y - 1.7); r.tyaw = p.yaw; r.seen = Date.now();
  if (p.eseq !== r.eseq) { r.eseq = p.eseq; if (p.emote) emote(r.av, p.emote); }
  return r;
}
function handleEvents(evs) {
  for (const e of evs) {
    const old = e.t < MP.joinedAt - 1;
    if (e.kind === 'chat') { chatLine(`<b style="color:#${esc(e.color)}">${esc(e.name)}:</b> ${esc(e.text)}`); if (!old && e.pid !== MP.id) { const r = MP.players.get(e.pid); if (r) say(r.av, e.text, 6); pop(); } }
    if (old) continue;
    if (e.kind === 'join' && e.name !== MP.name) chatLine(`${esc(e.name)} entered the Workshop`, true);
    if (e.kind === 'leave') chatLine(`${esc(e.name)} left`, true);
    if (e.kind === 'fit' && e.name !== MP.name) { const ev = D.events[e.ev % D.events.length], we = D.weather[e.we % D.weather.length]; chatLine(`${esc(e.name)} changed the fitting room: ${esc(e.what === 'weather' ? we.label : ev.label + ' → ' + outfitName(ev, we))}`, true); }
    if (e.kind === 'needle') chatLine(`🪡 ${esc(e.name)} found a golden needle (${e.found}/5)`, true);
    if (e.kind === 'dropready') chatLine(`🎉 All needles found! The drop is unlocked.`, true);
    if (e.kind === 'dropopen') chatLine(`🎁 ${esc(e.name)} opened the drop!`, true);
    if (e.kind === 'reset') { chatLine(`The needle hunt was reset. Go again!`, true); resetLocal(); }
  }
}
function sync(now) {
  if (!MP.on || MP.busy || now - MP.last < 120) return; MP.busy = true; MP.last = now;
  post('/api/sync', { id: MP.id, x: player.pos.x, y: player.pos.y + player.jumpY, z: player.pos.z, yaw: player.yaw, since: MP.seq })
    .then(r => {
      if (r.error === 'rejoin') { MP.on = false; return join(); }
      MP.seq = r.seq; const seen = new Set();
      r.players.forEach(p => { if (p.id === MP.id) return; seen.add(p.id); remoteAvatar(p); });
      for (const [id, rp] of MP.players) if (!seen.has(id)) { scene.remove(rp.av); MP.players.delete(id); }
      $('online').textContent = `● ${r.players.length} online`;
      handleEvents(r.events); applyWorld(r.world);
    }).catch(() => {}).finally(() => { MP.busy = false; });
}
function toggleQR() {
  const q = $('qr'); if (!q.classList.contains('hidden')) { q.classList.add('hidden'); if (!IS_TOUCH) lock(); return; }
  // opened via localhost -> share the WiFi address; opened via any other address (e.g. a public tunnel) -> share that same address
  const isLocal = /^(localhost|127\.|\[?::1)/.test(location.hostname);
  const url = isLocal ? (MP.lan || location.href) : location.origin + '/'; if (!/^https?:/.test(url)) { toast('The join QR works when the world is opened through server.py.', 4); return; }
  try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); $('qrimg').src = qr.createDataURL(10, 2); } catch (e) { }
  $('qrurl').textContent = url; q.classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock();
}
$('qr').addEventListener('click', toggleQR);

// start screen: solo vs multiplayer
const SW = ['d9a54a', '7a1e2c', '1f2a44', '0f3a2c', '5a3d6c', 'b5532a', '3a3a3f', 'f1e6cf'];
const BODIES = [['m', 'Masculine'], ['f', 'Feminine']];
const HATS = [['tophat', 'Top hat'], ['fedora', 'Fedora'], ['boater', 'Boater'], ['cap', 'Flat cap'], ['beanie', 'Beanie'], ['none', 'No hat']];
MP.hat = 'tophat';
let pv = null, formReady = false;
function setupPreview() {
  const c = $('preview'); if (!c || pv) return;
  try {
    const r = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(c.clientWidth || 200, c.clientHeight || 280, false);
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    const s2 = new T.Scene(); s2.add(new T.HemisphereLight(0xfff0d8, 0x302018, 1.6)); const d = new T.DirectionalLight(0xffe0b0, 2.2); d.position.set(2, 3, 3); s2.add(d); const d2 = new T.DirectionalLight(0x9ab0ff, 0.8); d2.position.set(-3, 2, -2); s2.add(d2);
    const disk = new T.Mesh(new T.CylinderGeometry(0.55, 0.6, 0.06, 40), lam(0xd0a040, { metalness: 0.8, roughness: 0.3 })); disk.position.y = -0.03; s2.add(disk);
    const cam = new T.PerspectiveCamera(28, (c.clientWidth || 200) / (c.clientHeight || 280), 0.1, 30); cam.position.set(0, 1.15, 4.6); cam.lookAt(0, 1.0, 0);
    pv = { r, s: s2, cam, av: null }; rebuildPreview();
  } catch (e) { pv = null; }
}
function rebuildPreview() { if (!pv) return; if (pv.av) pv.s.remove(pv.av); pv.av = makeAvatar({ id: 3, color: MP.color, hat: MP.hat, skin: MP.skin, body: MP.body }); pv.s.add(pv.av); emote(pv.av, 'wave'); }
function setupJoinForm(multi) {
  if (!formReady) {
    formReady = true;
    const pick = (wrap, btn) => { wrap.querySelectorAll('button').forEach(x => x.classList.remove('on')); btn.classList.add('on'); rebuildPreview(); };
    const sc = $('jcolors'); SW.forEach((c, i) => { const b = document.createElement('button'); b.style.background = '#' + c; if (i === 0) b.classList.add('on'); b.onclick = (ev) => { ev.stopPropagation(); MP.color = c; pick(sc, b); }; sc.appendChild(b); });
    const kc = $('jskins'); SKINS.forEach((c, i) => { const b = document.createElement('button'); b.style.background = '#' + c.toString(16).padStart(6, '0'); if (i === MP.skin) b.classList.add('on'); b.onclick = (ev) => { ev.stopPropagation(); MP.skin = i; pick(kc, b); }; kc.appendChild(b); });
    const bc = $('jbody'); BODIES.forEach(([k, l]) => { const b = document.createElement('button'); b.textContent = l; if (k === (MP.body || 'm')) b.classList.add('on'); b.onclick = (ev) => { ev.stopPropagation(); MP.body = k; pick(bc, b); }; bc.appendChild(b); });
    const hc = $('jhats'); HATS.forEach(([k, l], i) => { const b = document.createElement('button'); b.textContent = l; if (k === MP.hat) b.classList.add('on'); b.onclick = (ev) => { ev.stopPropagation(); MP.hat = k; pick(hc, b); }; hc.appendChild(b); });
    let saved = ''; try { saved = localStorage.getItem('ws_name') || ''; } catch (e) { }
    $('jname').value = saved; $('jname').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('gobtn').click(); });
    $('joinform').style.display = 'flex'; setupPreview();
  }
  $('gobtn').textContent = 'Enter the Workshop';
  if (!multi) $('mpnote').textContent = 'Solo visit · open it through server.py to meet other people';
}
$('gobtn').addEventListener('click', () => {
  MP.name = ($('jname').value || '').trim().slice(0, 16); try { localStorage.setItem('ws_name', MP.name); } catch (e) { }
  if (MP.available && !MP.on && !MP.wantJoin) join(); else if (!MP.available) rebuildMe();
  lock();
});
function enableMP(h) {
  if (MP.available) return; MP.available = true; MP.host = !!h.host; MP.lan = h.lan || ''; setupJoinForm(true);
  $('mpnote').textContent = `Multiplayer · ${h.players || 0} inside now` + (MP.host && !IS_TOUCH ? ' · you are the host (Shift+R resets the needle hunt)' : '');
}
if (IS_TOUCH) { $('keys').innerHTML = 'Left joystick to walk · drag to look · tap things to interact<br>💬 chat · 😀 emotes · 🎥 see yourself · 🧭 guided tour'; }
if (window.WS_MP && window.WS_MP.mp) {
  // the server marked this page as multiplayer when it sent it: show the character form straight away
  enableMP(window.WS_MP);
} else if (!window.WS_STATIC && /^https?:/.test(location.protocol)) {
  // fallback (older server): ask whether multiplayer is on; slow devices / tunnels can take a while
  const go = $('gobtn'); go.disabled = true; go.textContent = 'Connecting\u2026';
  const done = (ok) => { go.disabled = false; if (!ok) setupJoinForm(false); };
  const hello = (attempt) => {
    const ctl = (window.AbortController ? new AbortController() : null); const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 12000);
    fetch('/api/hello', ctl ? { signal: ctl.signal, cache: 'no-store' } : { cache: 'no-store' }).then(r => r.json()).then(h => {
      clearTimeout(timer); if (!h || !h.mp) { done(false); return; } enableMP(h); done(true);
    }).catch(() => { clearTimeout(timer); if (attempt < 4) setTimeout(() => hello(attempt + 1), 1000); else done(false); });
  };
  hello(1);
} else {
  setupJoinForm(false);
}

// ================= quality auto-tuning =================
let fpsAcc = 0, fpsN = 0, fpsChecked = false;
function setQuality(q) { quality = q; if (q === 'low') lite(scene); renderer.shadowMap.enabled = q === 'high'; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 1.5 : 1)); scene.traverse(o => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); } }); }

// ================= loop =================
const clock = new T.Clock(); let winAcc = 0, shadowAcc = 0, perfAcc = 0, perfN = 0, perfFps = 0;
dress(); drawWindow(0); updateNeedles(); lite(scene); needleSpots = buildNeedleSpots(); // sync: only obstacles every device has at this point
function mergeStatic() {
  const X = window.THREE_X; if (!X || !X.mergeGeometries) return 0;
  const exclude = new Set([man, mystery, prize, glass, me]); npcs.forEach(a => exclude.add(a)); needles.forEach(n => exclude.add(n.g));
  scene.updateMatrixWorld(true); const groups = new Map();
  scene.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.ia || Array.isArray(o.material)) return;
    const m = o.material; if (!m || m.transparent || m.visible === false) return;
    for (let p = o; p; p = p.parent) { if (exclude.has(p) || p.visible === false) return; }
    if (o.matrixWorld.determinant() < 0) return;
    const g = o.geometry; if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    const key = m.uuid + '|' + Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n') + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
    if (!groups.has(key)) groups.set(key, { m, list: [], cast: o.castShadow, recv: o.receiveShadow });
    groups.get(key).list.push(o);
  });
  let merged = 0;
  for (const gr of groups.values()) {
    if (gr.list.length < 2) continue;
    const geos = gr.list.map(o => { const gg = o.geometry.clone(); gg.applyMatrix4(o.matrixWorld); return gg; });
    let mg = null; try { mg = X.mergeGeometries(geos, false); } catch (e) { mg = null; }
    geos.forEach(gg => gg.dispose()); if (!mg) continue;
    const mesh = new T.Mesh(mg, gr.m); mesh.castShadow = gr.cast; mesh.receiveShadow = gr.recv; mesh.matrixAutoUpdate = false; scene.add(mesh);
    gr.list.forEach(o => o.parent && o.parent.remove(o)); merged += gr.list.length;
  }
  return merged;
}
const mergedCount = mergeStatic();
const tmpV = new T.Vector3();
function frameStep(dt, t) {
  let moving = false;
  if (tour.on && tour.anim) { const a = tour.anim; a.t = Math.min(1, a.t + dt / a.dur); const e = a.t < .5 ? 2 * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 2) / 2;
    camera.position.lerpVectors(a.from.p, a.to.p, e); player.yaw = a.from.yaw + (a.to.yaw - a.from.yaw) * e; player.pitch = a.from.pitch + (a.to.pitch - a.from.pitch) * e; if (a.t >= 1) tour.anim = null;
    player.pos.set(camera.position.x, 1.7, camera.position.z); }
  else if (!tour.on && !viewerOpen) {
    let fx = 0, fz = 0; const run = keys['shift'];
    if (!chatting) { if (keys['w'] || keys['arrowup']) fz -= 1; if (keys['s'] || keys['arrowdown']) fz += 1; if (keys['a'] || keys['arrowleft']) fx -= 1; if (keys['d'] || keys['arrowright']) fx += 1; }
    if (joy.id !== null) { fx = joy.x; fz = joy.y; }
    const mag = Math.min(1, Math.hypot(fx, fz));
    if (mag > 0.05) { moving = true; camYOverride = null; const l = Math.hypot(fx, fz); fx /= l; fz /= l; const sp = (run ? 6.2 : 3.3) * dt * mag; const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
      const dx = (fx * c + fz * s) * sp, dz = (-fx * s + fz * c) * sp;
      if (!blocked(player.pos.x + dx, player.pos.z)) player.pos.x += dx; if (!blocked(player.pos.x, player.pos.z + dz)) player.pos.z += dz; }
    if (player.vy !== 0 || player.jumpY > 0) { player.vy -= 12 * dt; player.jumpY = Math.max(0, player.jumpY + player.vy * dt); if (player.jumpY === 0) player.vy = 0; }
    const bob = moving && !thirdPerson ? Math.sin(t * 9) * 0.025 : 0;
    if (thirdPerson) {
      const back = 3.0; tmpV.set(player.pos.x + Math.sin(player.yaw) * back, (camYOverride || 1.7) + 0.7 + player.jumpY, player.pos.z + Math.cos(player.yaw) * back);
      if (player.pos.z < Z1) { tmpV.x = Math.max(X0 + 0.4, Math.min(X1 - 0.4, tmpV.x)); tmpV.z = Math.max(Z0 + 0.4, Math.min(Z1 - 0.4, tmpV.z)); }
      camera.position.copy(tmpV);
    } else camera.position.set(player.pos.x, (camYOverride || 1.7) + bob + player.jumpY, player.pos.z);
    needles.forEach((n, i) => { if (!n.taken && Math.hypot(n.x - player.pos.x, n.z - player.pos.z) < 1.1) collect(i); });
  }
  camera.rotation.set(thirdPerson && !tour.on ? player.pitch - 0.18 : player.pitch, player.yaw, 0);
  // own avatar
  me.visible = thirdPerson && !tour.on; me.position.set(player.pos.x, player.jumpY, player.pos.z); me.rotation.y = player.yaw + Math.PI; me.userData.speed = moving ? 1 : 0; animateAvatar(me, dt, t);
  // remote avatars
  const k = 1 - Math.exp(-10 * dt);
  for (const r of MP.players.values()) { const av = r.av; const ox = av.position.x, oz = av.position.z; av.position.x += (r.tx - ox) * k; av.position.z += (r.tz - oz) * k; av.position.y += (r.ty - av.position.y) * k;
    let dy = (r.tyaw + Math.PI) - av.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); av.rotation.y += dy * k; av.userData.speed = Math.hypot(av.position.x - ox, av.position.z - oz) / Math.max(dt, 1e-3); animateAvatar(av, dt, t); }
  npcs.forEach(a => animateRealTailor(a, t));
  npcs.forEach(a => { const dx = player.pos.x - a.position.x, dz = player.pos.z - a.position.z; if (Math.hypot(dx, dz) < 4) { const want = Math.atan2(dx, dz); let d = want - a.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.rotation.y += d * Math.min(1, dt * 3); } a.userData.speed = 0; animateAvatar(a, dt, t); });
  man.rotation.y = Math.PI / 2 + Math.sin(t * 0.6) * 0.35;
  moveNeedles(); needles.forEach((n, i) => { if (!n.taken) { n.g.rotation.y = t * 1.6 + i; n.g.position.y = 0.75 + Math.sin(t * 2 + i) * 0.12; n.gl.material.opacity = 0.6 + 0.4 * Math.sin(t * 4 + i); } });
  sparkles.forEach((s, i) => { s.material.opacity = 0.35 + 0.35 * Math.sin(t * 3 + i * 1.7); });
  mystery.rotation.y = t * 0.8; mystery.position.y = 1.4 + Math.sin(t * 1.5) * 0.05;
  if (dropState === 'ready') glass.material.opacity = 0.16 + 0.12 * Math.sin(t * 5);
  if (dropAnim > 0 && dropAnim < 1) { dropAnim = Math.min(1, dropAnim + dt / 1.2); glass.position.y = 1.62 + dropAnim * 2.6; }
  if (prize.visible) prize.rotation.y = t * 0.9;
  for (let i = confetti.length - 1; i >= 0; i--) { const c = confetti[i]; c.v.y -= 6 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.r * dt; c.m.rotation.y += c.r * dt; if (c.m.position.y < 0.02) { c.m.position.y = 0.02; c.v.set(0, 0, 0); } }
  winAcc += dt; if (winAcc > 1 / 10) { drawWindow(t); winAcc = 0; }
  shadowAcc += dt; if (shadowAcc > 0.33) { renderer.shadowMap.needsUpdate = true; shadowAcc = 0; }
  perfAcc += dt; perfN++; if (perfAcc > 0.5) { perfFps = perfN / perfAcc; perfAcc = 0; perfN = 0; const pe = document.getElementById('perf'); if (pe && pe.style.display !== 'none') pe.textContent = `${perfFps.toFixed(0)} FPS \u00b7 ${renderer.info.render.calls} draws \u00b7 ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris \u00b7 ${quality}`; }
  if (ui.toastT > 0) { ui.toastT -= dt; if (ui.toastT <= 0) $('toast').classList.remove('on'); }
  updateTarget();
  // auto quality: after 4 s, drop to low if slow
  if (!fpsChecked && t > 1.5) { fpsAcc += dt; fpsN++; if (fpsAcc > 4) { fpsChecked = true; const fps = fpsN / fpsAcc; if (fps < 28 && quality === 'high') { quality = 'medium'; renderer.setPixelRatio(1); toast('Low-power mode on for smoother movement.', 3); } } }
}
function loop() { const dt = Math.min(0.05, clock.getDelta()); const t = clock.elapsedTime; frameStep(dt, t); sync(performance.now()); if (quality === 'high' && composer) composer.render(); else renderer.render(scene, camera);
  if (pv && pv.av && !startEl.classList.contains('hidden')) { pv.av.rotation.y = Math.sin(t * 0.6) * 0.9; if (!pv.av.userData.emoteT && Math.floor(t) % 6 === 0) emote(pv.av, 'wave'); animateAvatar(pv.av, dt, t); pv.r.render(pv.s, pv.cam); }
  requestAnimationFrame(loop); }
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); });
if (quality === 'high') setupBloom();
camera.position.copy(player.pos);
loop();

// test hooks (automated checks; harmless for visitors)
window.__ws = { teleport, stations: STATION_LIST, interact: (kind) => { const m = interactives.find(o => o.userData.ia.kind === kind); if (m) interact(m); }, collectAll: () => needles.forEach((n, i) => collect(i)), needlePos: () => needles.map(n => [n.x, n.z]), needleSpotCount: () => (needleSpots || []).length, closeViewer,
  state: () => ({ found, dropState, ev: fit.ev, we: fit.we, mp: MP.on, others: MP.players.size, quality, draws: renderer.info.render.calls, merged: mergedCount }), hideStart: () => startEl.classList.add('hidden'),
  view: (p, l) => { const a = lookAngles(p, l); player.pos.set(p[0], 1.7, p[2]); camYOverride = p[1]; player.yaw = a.yaw; player.pitch = a.pitch; },
  third: (on) => { thirdPerson = on; }, emote: doEmote, chat: (txt) => { act({ type: 'chat', text: txt }); say(me, txt, 6); },
  join: (name, color, hat) => { MP.name = name; MP.color = color || MP.color; MP.hat = hat || MP.hat; startEl.classList.add('hidden'); return join(); }, setQuality, fpsOff: () => { fpsChecked = true; } };
})();
