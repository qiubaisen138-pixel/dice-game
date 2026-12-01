import * as THREE from 'three';

export const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans CJK TC","Noto Sans TC",sans-serif';

export const PLANT_META = {
  '核能':  { color: '#7c6fd6', icon: '☢️', weather: '天氣不影響' },
  '火力':  { color: '#d9534f', icon: '🔥', weather: '天氣不影響；碳稅對象' },
  '水力':  { color: '#2b8cbe', icon: '💧', weather: '天氣不影響' },
  '太陽能': { color: '#f2a900', icon: '☀️', weather: '晴天 ×2／陰天 ×0' },
  '風力':  { color: '#2aa198', icon: '🌀', weather: '背風 ×0／季風 ×2' },
  '地熱':  { color: '#c0652b', icon: '♨️', weather: '天氣不影響' },
  '生質能': { color: '#5a9e3a', icon: '🌿', weather: '天氣不影響' },
  '洋流':  { color: '#1f6f8b', icon: '🌊', weather: '季風 ×2' },
};

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });

function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
const box = (w, h, d, color, o) => mesh(new THREE.BoxGeometry(w, h, d), std(color, o));
const cyl = (rt, rb, h, color, seg = 20, o) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), std(color, o));

/* ---------- 文字：Canvas 轉貼圖 ---------- */
export function tileLabelTexture(tile) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = '#334155';
  g.font = `bold 20px ${FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(String(tile.index), 7, 5);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (tile.type === 'normal') {
    g.fillStyle = tile.value > 0 ? '#117a3d' : '#b42318';
    g.font = `bold 40px ${FONT}`;
    g.fillText((tile.value > 0 ? '+' : '') + tile.value, 64, 70);
    g.fillStyle = '#475569';
    g.font = `20px ${FONT}`;
    g.fillText('電力', 64, 104);
  } else {
    g.fillStyle = '#1e293b';
    const len = tile.name.length;
    g.font = `bold ${len > 3 ? 28 : 34}px ${FONT}`;
    g.fillText(tile.name, 64, 70);
    if (tile.type === 'plant') {
      g.font = `18px ${FONT}`;
      g.fillStyle = '#475569';
      g.fillText('電廠', 64, 102);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function makeTextSprite(text, { color = '#ffffff', bg = 'rgba(15,23,42,0.85)', size = 44 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `bold ${size}px ${FONT}`;
  const w = Math.ceil(g.measureText(text).width) + 36;
  c.width = w;
  c.height = size + 24;
  g.font = `bold ${size}px ${FONT}`;
  g.fillStyle = bg;
  const r = 18;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, r);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  const h = 0.34;
  sp.scale.set((h * c.width) / c.height, h, 1);
  sp.renderOrder = 20;
  return sp;
}

function blobShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(0,0,0,0.45)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
let _blob;
export function blobShadow(size = 0.5) {
  _blob = _blob || blobShadowTexture();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: _blob, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  return m;
}

/* ---------- 玩家形狀（頭部）與棋偶 ---------- */
export function shapeMesh(shape, size, color) {
  let geo;
  switch (shape) {
    case 'cube': geo = new THREE.BoxGeometry(size * 1.7, size * 1.7, size * 1.7); break;
    case 'cone': geo = new THREE.ConeGeometry(size * 1.15, size * 2.2, 24); break;
    case 'octa': geo = new THREE.OctahedronGeometry(size * 1.25); break;
    case 'dodeca': geo = new THREE.DodecahedronGeometry(size * 1.2); break;
    default: geo = new THREE.SphereGeometry(size * 1.05, 24, 16);
  }
  return mesh(geo, std(color, { roughness: 0.4, metalness: 0.15 }));
}

export function makePawn(style) {
  const g = new THREE.Group();
  const color = new THREE.Color(style.color);
  const dark = color.clone().multiplyScalar(0.55);
  const suit = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 });

  // 腿（獨立樞軸）
  const legs = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * 0.09, 0.22, 0);
    const l = mesh(new THREE.BoxGeometry(0.1, 0.22, 0.12), std(dark));
    l.position.y = -0.11;
    p.add(l);
    g.add(p);
    return p;
  });
  // 軀幹 + 電表
  const torso = mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.34, 20), suit);
  torso.position.y = 0.39;
  g.add(torso);
  const meter = box(0.11, 0.1, 0.04, '#f2c230', { emissive: '#7a5b00', emissiveIntensity: 0.35 });
  meter.position.set(0, 0.42, 0.17);
  g.add(meter);
  const belt = cyl(0.195, 0.195, 0.05, '#262b33', 20);
  belt.position.y = 0.25;
  g.add(belt);
  // 手臂（肩關節）
  const arms = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * 0.22, 0.52, 0);
    const a = mesh(new THREE.BoxGeometry(0.08, 0.27, 0.08), suit);
    a.position.y = -0.13;
    const hand = mesh(new THREE.SphereGeometry(0.05, 12, 8), std('#f1d2b5'));
    hand.position.y = -0.28;
    p.add(a, hand);
    g.add(p);
    return p;
  });
  // 圓潤工程師頭部、眼睛與安全帽（所有玩家以服裝顏色辨識）
  const skin = std('#f3d9c1', { roughness: 0.72 });
  const head = mesh(new THREE.SphereGeometry(0.145, 24, 18), skin);
  head.position.set(0, 0.72, 0.015);
  g.add(head);
  const eyeWhite = std('#ffffff', { roughness: 0.25 });
  const pupilMat = std('#172b3b', { roughness: 0.25 });
  for (const x of [-0.052, 0.052]) {
    const eye = mesh(new THREE.SphereGeometry(0.035, 14, 10), eyeWhite);
    eye.position.set(x, 0.735, 0.137);
    const pupil = mesh(new THREE.SphereGeometry(0.018, 12, 8), pupilMat);
    pupil.position.set(x + 0.004, 0.733, 0.166);
    g.add(eye, pupil);
  }
  const smile = mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 16, Math.PI), std('#9b5d50'));
  smile.position.set(0, 0.675, 0.145);
  smile.rotation.z = Math.PI;
  g.add(smile);
  // 安全帽帽殼、帽簷與正面識別燈
  const helmet = mesh(new THREE.SphereGeometry(0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    std(style.color, { roughness: 0.36, metalness: 0.12 }));
  helmet.position.set(0, 0.79, 0.005);
  g.add(helmet);
  const brim = cyl(0.17, 0.17, 0.025, style.color, 24);
  brim.position.set(0, 0.79, 0.012);
  g.add(brim);
  const helmetLamp = mesh(new THREE.SphereGeometry(0.025, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#fff2a8', emissive: '#ffc928', emissiveIntensity: 1.5 }));
  helmetLamp.position.set(0, 0.81, 0.15);
  g.add(helmetLamp);
  // 胸前發光能源徽章
  const badge = mesh(new THREE.CircleGeometry(0.055, 20),
    new THREE.MeshStandardMaterial({ color: '#a5f3fc', emissive: '#22d3ee', emissiveIntensity: 1.2, side: THREE.DoubleSide }));
  badge.position.set(0, 0.43, 0.195);
  g.add(badge);
  const badgeRing = mesh(new THREE.TorusGeometry(0.058, 0.009, 6, 20),
    std('#e0fbff', { emissive: '#67e8f9', emissiveIntensity: 0.8 }));
  badgeRing.position.copy(badge.position);
  g.add(badgeRing);

  g.add(blobShadow(0.55));
  g.userData = { legs, arms, head, torso, badge };
  return g;
}

/* ---------- 電廠模型 ---------- */
function outlineOf(roof) {
  const o = new THREE.Mesh(roof.geometry,
    new THREE.MeshBasicMaterial({ color: 0xffe14d, side: THREE.BackSide, transparent: true, opacity: 1 }));
  o.position.copy(roof.position);
  o.rotation.copy(roof.rotation);
  o.scale.copy(roof.scale).multiplyScalar(1.12);
  o.visible = false;
  roof.parent.add(o);
  return o;
}

export function makePlant(name) {
  const g = new THREE.Group();
  const spin = [];
  let roof;
  switch (name) {
    case '核能': {
      for (const x of [-0.16, 0.16]) {
        const t = cyl(0.09, 0.14, 0.5, '#d7dce2', 24);
        t.position.set(x, 0.25, -0.1);
        g.add(t);
      }
      const base = box(0.62, 0.1, 0.5, '#8b96a3');
      base.position.y = 0.05;
      g.add(base);
      roof = mesh(new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std('#8f86e0'));
      roof.position.set(0, 0.1, 0.15);
      g.add(roof);
      break;
    }
    case '火力': {
      const b = box(0.5, 0.3, 0.34, '#a8453f');
      b.position.set(0, 0.15, 0.1);
      g.add(b);
      roof = box(0.54, 0.05, 0.38, '#5b2622');
      roof.position.set(0, 0.325, 0.1);
      g.add(roof);
      for (const x of [-0.14, 0.14]) {
        const c = cyl(0.045, 0.06, 0.55, '#e6e6e6', 16);
        c.position.set(x, 0.3, -0.12);
        g.add(c);
        const band = cyl(0.047, 0.047, 0.06, '#d9534f', 16);
        band.position.set(x, 0.5, -0.12);
        const rim = cyl(0.052, 0.052, 0.025, '#f3f4f6', 16);
        rim.position.set(x, 0.585, -0.12);
        g.add(band, rim);
      }
      break;
    }
    case '水力': {
      const dam = box(0.62, 0.34, 0.14, '#9aa5b1');
      dam.position.set(0, 0.17, 0);
      g.add(dam);
      const water = box(0.6, 0.26, 0.3, '#3d9ad6', { transparent: true, opacity: 0.85 });
      water.position.set(0, 0.13, -0.22);
      g.add(water);
      roof = box(0.64, 0.05, 0.16, '#566573');
      roof.position.set(0, 0.365, 0);
      g.add(roof);
      const house = box(0.18, 0.16, 0.14, '#cfd6dd');
      house.position.set(0, 0.08, 0.17);
      g.add(house);
      break;
    }
    case '太陽能': {
      const base = box(0.64, 0.05, 0.5, '#8b96a3');
      base.position.y = 0.025;
      g.add(base);
      for (const x of [-0.19, 0, 0.19]) {
        const p = box(0.17, 0.025, 0.36, '#1f3a6b', { metalness: 0.6, roughness: 0.25 });
        p.position.set(x, 0.2, 0);
        p.rotation.x = -0.5;
        g.add(p);
        const leg = box(0.03, 0.15, 0.03, '#c6ccd3');
        leg.position.set(x, 0.1, 0.06);
        g.add(leg);
        if (!roof) roof = p;
      }
      break;
    }
    case '風力': {
      const tower = cyl(0.03, 0.055, 0.62, '#eef1f4', 14);
      tower.position.set(0, 0.31, 0);
      g.add(tower);
      roof = box(0.1, 0.09, 0.2, '#cdd5dc');
      roof.position.set(0, 0.64, 0);
      g.add(roof);
      const rotor = new THREE.Group();
      rotor.position.set(0, 0.64, 0.12);
      for (let i = 0; i < 3; i++) {
        const b = box(0.045, 0.3, 0.012, '#ffffff');
        b.position.y = 0.15;
        const pivot = new THREE.Group();
        pivot.rotation.z = (i * Math.PI * 2) / 3;
        pivot.add(b);
        rotor.add(pivot);
      }
      g.add(rotor);
      spin.push({ obj: rotor, axis: 'z', speed: 1.6 });
      break;
    }
    case '地熱': {
      roof = mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std('#c46a35'));
      roof.position.set(0, 0.06, 0.05);
      g.add(roof);
      const base = cyl(0.26, 0.28, 0.06, '#7a6a5c', 24);
      base.position.set(0, 0.03, 0.05);
      g.add(base);
      for (const [x, z] of [[-0.2, -0.17], [0.2, -0.15]]) {
        const pipe = cyl(0.03, 0.03, 0.3, '#b8c0c9', 12);
        pipe.position.set(x, 0.15, z);
        g.add(pipe);
        const steam = mesh(new THREE.SphereGeometry(0.06, 10, 8), std('#ffffff', { transparent: true, opacity: 0.55 }), { cast: false });
        steam.position.set(x, 0.38, z);
        g.add(steam);
        spin.push({ obj: steam, axis: 'bob', speed: 1.2, base: 0.38 });
      }
      break;
    }
    case '生質能': {
      const silo = cyl(0.12, 0.12, 0.42, '#d9c27a', 20);
      silo.position.set(-0.12, 0.21, -0.05);
      g.add(silo);
      roof = mesh(new THREE.ConeGeometry(0.14, 0.16, 20), std('#5a9e3a'));
      roof.position.set(-0.12, 0.5, -0.05);
      g.add(roof);
      const barn = box(0.26, 0.2, 0.3, '#8a5a3b');
      barn.position.set(0.15, 0.1, 0.08);
      g.add(barn);
      const barnRoof = box(0.3, 0.04, 0.34, '#4d3223');
      barnRoof.position.set(0.15, 0.22, 0.08);
      g.add(barnRoof);
      break;
    }
    case '洋流': {
      const sea = cyl(0.3, 0.3, 0.05, '#2a86a8', 28, { transparent: true, opacity: 0.8 });
      sea.position.y = 0.025;
      g.add(sea);
      roof = cyl(0.15, 0.17, 0.1, '#e8eef2', 20);
      roof.position.set(0, 0.12, 0);
      g.add(roof);
      const mast = cyl(0.02, 0.02, 0.28, '#f2c230', 10);
      mast.position.set(0, 0.3, 0);
      g.add(mast);
      const rotor = new THREE.Group();
      rotor.position.set(0, 0.1, 0.18);
      for (let i = 0; i < 4; i++) {
        const b = box(0.2, 0.03, 0.01, '#9fd3e6');
        const pv = new THREE.Group();
        pv.rotation.z = (i * Math.PI) / 2;
        pv.add(b);
        rotor.add(pv);
      }
      g.add(rotor);
      spin.push({ obj: rotor, axis: 'z', speed: 1.1 });
      break;
    }
  }
  const outline = outlineOf(roof);
  g.userData = { roof, outline, spin, name };
  return g;
}

/* ---------- 中央發電廠總部 ---------- */
export function makeHeadquarters() {
  const g = new THREE.Group();
  const mat = (c, extra = {}) => std(c, { roughness: 0.42, metalness: 0.18, ...extra });
  const addBox = (w, h, d, c, y, z = 0) => {
    const m = mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(0, y, z); g.add(m); return m;
  };
  addBox(1.65, 0.18, 1.35, '#34495e', 0.12);
  addBox(1.35, 0.58, 1.05, '#dce8f0', 0.48);
  addBox(1.42, 0.09, 1.12, '#38a7b9', 0.82);
  // 玻璃帷幕與入口
  for (const x of [-0.42, 0, 0.42]) {
    const pane = mesh(new THREE.BoxGeometry(0.28, 0.38, 0.025),
      new THREE.MeshStandardMaterial({ color: '#5bc0d2', emissive: '#14566a', emissiveIntensity: 0.25, metalness: 0.35, roughness: 0.2 }));
    pane.position.set(x, 0.5, 0.54); g.add(pane);
  }
  const door = mesh(new THREE.BoxGeometry(0.2, 0.34, 0.035), mat('#263746'));
  door.position.set(0, 0.35, 0.56); g.add(door);
  // 屋頂控制塔與能源核心
  const tower = mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), mat('#8ca3b5'));
  tower.position.set(0, 1.08, -0.12); g.add(tower);
  const core = mesh(new THREE.SphereGeometry(0.19, 20, 14),
    new THREE.MeshStandardMaterial({ color: '#fff0a6', emissive: '#fbbf24', emissiveIntensity: 1.5, roughness: 0.25 }));
  core.position.set(0, 1.42, -0.12); g.add(core);
  const ring = mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 32),
    new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#0891b2', emissiveIntensity: 1.1 }));
  ring.position.copy(core.position); ring.rotation.x = Math.PI / 2; g.add(ring);
  // 四角能源指示燈
  for (const [x, z] of [[-0.62,-0.42],[0.62,-0.42],[-0.62,0.42],[0.62,0.42]]) {
    const lamp = mesh(new THREE.SphereGeometry(0.045, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#a5f3fc', emissive: '#22d3ee', emissiveIntensity: 1.4 }));
    lamp.position.set(x, 0.9, z); g.add(lamp);
  }
  g.userData.core = core;
  g.userData.ring = ring;
  return g;
}

/* ---------- 旗標（權屬牌） ---------- */
export function makeFlag(style) {
  const g = new THREE.Group();
  const pole = cyl(0.012, 0.012, 0.9, '#d9dee4', 8);
  pole.position.y = 0.45;
  g.add(pole);
  const cloth = mesh(new THREE.PlaneGeometry(0.3, 0.2),
    new THREE.MeshStandardMaterial({ color: style.color, side: THREE.DoubleSide, roughness: 0.7 }));
  const pivot = new THREE.Group();
  pivot.position.set(0.012, 0.78, 0);
  cloth.position.x = 0.15;
  pivot.add(cloth);
  const sym = shapeMesh(style.shape, 0.045, '#ffffff');
  sym.position.set(0.15, 0, 0.012);
  pivot.add(sym);
  g.add(pivot);
  const top = mesh(new THREE.SphereGeometry(0.025, 10, 8), std('#f2c230'));
  top.position.y = 0.91;
  g.add(top);
  g.userData = { cloth: pivot };
  return g;
}

/* ---------- 骰子 ---------- */
const DIE_FACES = [3, 4, 1, 6, 2, 5]; // +x,-x,+y,-y,+z,-z（對面和為 7）
function pipTexture(n) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#cbd5e1';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 122);
  const pos = {
    1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[34, 34], [64, 64], [94, 94]],
    4: [[34, 34], [94, 34], [34, 94], [94, 94]],
    5: [[34, 34], [94, 34], [64, 64], [34, 94], [94, 94]],
    6: [[34, 30], [94, 30], [34, 64], [94, 64], [34, 98], [94, 98]],
  }[n];
  g.fillStyle = n === 1 ? '#dc2626' : '#111827';
  for (const [x, y] of pos) {
    g.beginPath();
    g.arc(x, y, n === 1 ? 17 : 11, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function makeDie() {
  const mats = DIE_FACES.map((n) => new THREE.MeshStandardMaterial({ map: pipTexture(n), roughness: 0.35 }));
  const d = mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), mats);
  return d;
}
export function dieQuat(value, yaw = 0) {
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  switch (value) {
    case 6: e.set(Math.PI, 0, 0); break;
    case 3: e.set(0, 0, Math.PI / 2); break;
    case 4: e.set(0, 0, -Math.PI / 2); break;
    case 2: e.set(-Math.PI / 2, 0, 0); break;
    case 5: e.set(Math.PI / 2, 0, 0); break;
    default: e.set(0, 0, 0);
  }
  q.setFromEuler(e);
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return qy.multiply(q);
}
