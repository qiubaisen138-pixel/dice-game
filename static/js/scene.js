import * as THREE from 'three';
import {
  tileLabelTexture, makeTextSprite, makePawn, makePlant, makeFlag, makeDie, dieQuat, makeHeadquarters,
} from './models.js';

export const BOARD_SIZE = 44;
const TILE_TOP = 0.37;
const TILE_COLOR = {
  start: '#9ad7a8', normal: '#e8ecf0', plant: '#a9cbe8', weather: '#f1e4a6',
  event: '#d4b9e4', prison: '#e3a09a', parking: '#c4c9cf', jail: '#f0b36b',
};
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;

export function tileCoords(i) {
  if (i <= 11) return [0, i];
  if (i <= 22) return [i - 11, 11];
  if (i <= 33) return [11, 33 - i];
  return [44 - i, 0];
}

export class World {
  constructor(container) {
    this.container = container;
    this.tweens = [];
    this.fast = false;
    this.low = false;
    this.pawns = {};
    this.flags = {};
    this.spokes = {};
    this.plantModels = {};
    this.tileMeshes = [];
    this.highlight = new Set();
    this.mode = 'iso';
    this.rig = { tx: 0, ty: 0, tz: 0.2, yaw: 0, pitch: Math.PI / 4, dist: 18 };
    this.shakeAmp = 0;
    this.built = false;
    this.activePawn = null;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.25;
    r.domElement.setAttribute('aria-label', '電力大富翁 3D 棋盤（文字資訊見旁邊面板）');
    r.domElement.setAttribute('role', 'img');
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#cfd9e4');
    this.scene.fog = new THREE.Fog('#cfd9e4', 30, 70);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
    this.fitCam = new THREE.PerspectiveCamera(40, 1, 0.1, 120);

    this.initLights();
    this.initBackdrop();
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  /* ---------------- 燈光 ---------------- */
  initLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#dce9ff', '#7a8594', 1.7)); // 偏冷環境光
    const key = (this.key = new THREE.DirectionalLight('#fff3df', 3.0)); // 左前上方主光
    key.position.set(-9, 13, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const c = key.shadow.camera;
    c.left = -14; c.right = 14; c.top = 14; c.bottom = -14; c.near = 1; c.far = 55;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    s.add(key);
    const rim = new THREE.DirectionalLight('#9ec5ff', 1.1); // 對側柔和輪廓光
    rim.position.set(8, 6, -10);
    s.add(rim);
    // 預建兩盞局部天候光（避免執行中新增燈造成著色器重編）
    this.glowLights = [0, 1].map(() => {
      const l = new THREE.PointLight('#ffffff', 0, 3.2, 1.6);
      l.position.set(0, 1, 0);
      s.add(l);
      return l;
    });
  }

  initBackdrop() {
    const s = this.scene;
    // 海面與圓形島嶼地形：棋盤置於草地島心，外圈以沙灘及淺海收邊
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: '#78b9d1', roughness: 0.32, metalness: 0.12 }));
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.82;
    ocean.receiveShadow = true;
    s.add(ocean);
    const islandBase = new THREE.Mesh(new THREE.CylinderGeometry(10.25, 10.65, 0.72, 96),
      new THREE.MeshStandardMaterial({ color: '#b8a17b', roughness: 0.95 }));
    islandBase.position.y = -0.43;
    islandBase.receiveShadow = true;
    islandBase.castShadow = true;
    s.add(islandBase);
    const beach = new THREE.Mesh(new THREE.CylinderGeometry(10.18, 10.22, 0.12, 96),
      new THREE.MeshStandardMaterial({ color: '#e7d5a8', roughness: 0.92 }));
    beach.position.y = -0.07;
    beach.receiveShadow = true;
    s.add(beach);
    const grass = new THREE.Mesh(new THREE.CylinderGeometry(9.98, 10.12, 0.12, 96),
      new THREE.MeshStandardMaterial({ color: '#79ad78', roughness: 1 }));
    grass.position.y = -0.005;
    grass.receiveShadow = true;
    grass.castShadow = true;
    s.add(grass);
    // 海岸淺水環帶
    const shore = new THREE.Mesh(new THREE.TorusGeometry(10.36, 0.18, 8, 96),
      new THREE.MeshStandardMaterial({ color: '#b5e0df', roughness: 0.38, metalness: 0.08 }));
    shore.rotation.x = Math.PI / 2;
    shore.position.y = -0.35;
    s.add(shore);
    this.island = new THREE.Group();
    s.add(this.island);
    // 岸邊岩石與低矮植栽，避免遮擋棋盤
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24;
      const radius = 8.45 + (i % 3) * 0.22;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 4) * 0.035, 0),
        new THREE.MeshStandardMaterial({ color: i % 2 ? '#8eaa8a' : '#b4bfa7', roughness: 1, flatShading: true }));
      rock.position.set(Math.cos(a) * radius, 0.02, Math.sin(a) * radius);
      rock.scale.y = 0.55;
      rock.castShadow = true;
      this.island.add(rock);
    }

    // 遠景山脊：低飽和、低對比
    this.backdrop = new THREE.Group();
    const cols = ['#a9b6c6', '#9fadbf', '#b4c0cd'];
    for (let i = 0; i < 14; i++) {
      const h = 3 + ((i * 37) % 7) * 0.9;
      const m = new THREE.Mesh(new THREE.ConeGeometry(2.6 + (i % 3), h, 5),
        new THREE.MeshStandardMaterial({ color: cols[i % 3], roughness: 1, flatShading: true }));
      m.position.set(-32 + i * 4.8, h / 2 - 0.2, -24 - (i % 3) * 3);
      m.rotation.y = i;
      this.backdrop.add(m);
    }
    s.add(this.backdrop);

    // 遠方柔和雲團（靜態環境模型）
    this.clouds = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const cloud = new THREE.Group();
      const cx = -22 + i * 7.2, cz = -16 - (i % 3) * 3.5;
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.8 + (j % 2) * 0.18, 14, 10),
          new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 1, transparent: true, opacity: 0.78 }));
        puff.position.set((j - 1.5) * 0.72, 8 + (j % 2) * 0.18, 0);
        cloud.add(puff);
      }
      cloud.position.set(cx, 0, cz);
      this.clouds.add(cloud);
    }
    s.add(this.clouds);

    // 浮塵
    const n = 70;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = Math.random() * 5 + 0.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.05, transparent: true, opacity: 0.55, depthWrite: false }));
    s.add(this.dust);

    // 骰子（預建）
    this.dice = [makeDie(), makeDie()];
    this.dice.forEach((d) => { d.visible = false; s.add(d); });
    this.diceRest = [new THREE.Vector3(-0.8, 0.52, 1.55), new THREE.Vector3(0.1, 0.52, 1.85)];
  }

  /* ---------------- 棋盤 ---------------- */
  tilePos(i) {
    const [c, r] = tileCoords(i);
    return new THREE.Vector3(c - 5.5, TILE_TOP, 5.5 - r);
  }

  inwardOf(i) {
    const [c, r] = tileCoords(i);
    const d = new THREE.Vector3(c === 0 ? 1 : c === 11 ? -1 : 0, 0, r === 0 ? -1 : r === 11 ? 1 : 0);
    return d.normalize();
  }

  buildBoard(board) {
    this.boardGroup = new THREE.Group();
    const bg = this.boardGroup;
    const m = (w, h, d, color, o = {}) => {
      const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, ...o }));
      x.castShadow = true;
      x.receiveShadow = true;
      return x;
    };
    // 霧銀機殼 + 倒角邊 + 石墨道路
    const lip = m(13.1, 0.1, 13.1, '#c3cbd4', { metalness: 0.6, roughness: 0.35 });
    lip.position.y = 0.05;
    const slab = m(12.7, 0.25, 12.7, '#59626c');
    slab.position.y = 0.125;
    const bevel = m(12.8, 0.04, 12.8, '#e8edf2', { metalness: 0.7, roughness: 0.3 });
    bevel.position.y = 0.26;
    const plate = m(9.9, 0.06, 9.9, '#66707b');
    plate.position.y = 0.28;
    bg.add(lip, slab, bevel, plate);

    board.forEach((t) => {
      const p = this.tilePos(t.index);
      const tile = m(0.92, 0.12, 0.92, TILE_COLOR[t.type] || '#fff', { roughness: 0.6, metalness: 0.05 });
      tile.position.set(p.x, TILE_TOP - 0.06, p.z);
      bg.add(tile);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88),
        new THREE.MeshBasicMaterial({ map: tileLabelTexture(t), transparent: true, toneMapped: false }));
      label.rotation.x = -Math.PI / 2;
      label.position.set(p.x, TILE_TOP + 0.003, p.z);
      bg.add(label);
      this.tileMeshes[t.index] = tile;
    });

    // 電力線：環線 + 十字 + 中央變電站
    const yellow = new THREE.MeshStandardMaterial({ color: '#f2c230', emissive: '#7a5b00', emissiveIntensity: 0.55, roughness: 0.4 });
    const line = (x1, z1, x2, z2, mat = yellow) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const l = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x2 - x1) > Math.abs(z2 - z1) ? len : 0.08, 0.04, Math.abs(x2 - x1) > Math.abs(z2 - z1) ? 0.08 : len), mat);
      l.position.set((x1 + x2) / 2, 0.34, (z1 + z2) / 2);
      bg.add(l);
      return l;
    };
    const R = 3.2;
    line(-R, -R, R, -R); line(-R, R, R, R); line(-R, -R, -R, R); line(R, -R, R, R);
    line(-R, 0, R, 0); line(0, -R, 0, R);
    // 中央總部平台與精緻控制中心
    const hubPad = m(1.9, 0.12, 1.75, '#42596a', { metalness: 0.45, roughness: 0.32 });
    hubPad.position.set(0, 0.38, 0);
    const hq = makeHeadquarters();
    hq.position.set(0, 0.44, 0);
    hq.scale.setScalar(1.08);
    this.headquarters = hq;
    this.hubTop = hq.userData.core;
    bg.add(hubPad, hq);

    // 廠區低矮建築（後景裝飾，低效能模式可隱藏）
    this.decor = new THREE.Group();
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        if (Math.abs(i) <= 1 && Math.abs(j) <= 1) continue;
        if (i === 0 || j === 0) continue;
        const h = 0.12 + (Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1) * 0.3;
        const b = m(0.55, h, 0.55, (i + j) % 2 ? '#aeb7c1' : '#8f99a5');
        b.position.set(i * 0.82, 0.31 + h / 2, j * 0.82);
        this.decor.add(b);
      }
    }
    bg.add(this.decor);

    // 電廠、輸電支線
    board.filter((t) => t.type === 'plant').forEach((t) => {
      const p = this.tilePos(t.index);
      const d = this.inwardOf(t.index);
      const model = makePlant(t.name);
      model.position.copy(p).addScaledVector(d, 0.14);
      model.rotation.y = Math.atan2(-d.x, -d.z); // 正面朝外側，高物件靠向中央
      model.scale.setScalar(0.82);
      bg.add(model);
      this.plantModels[t.name] = model;
      const end = p.clone().addScaledVector(d, 0.5);
      const stop = d.clone().multiplyScalar(R + 0.04);
      const tx = d.x !== 0 ? stop.x : end.x;
      const tz = d.z !== 0 ? stop.z : end.z;
      const mat = yellow.clone();
      const sp = line(end.x, end.z, tx, tz, mat);
      this.spokes[t.name] = sp;
      sp.userData.baseColor = mat.color.clone();
    });
    this.scene.add(bg);
    this.built = true;
  }

  /* ---------------- 玩家／旗標 ---------------- */
  rebuildPlayers(state) {
    Object.values(this.pawns).forEach((p) => this.scene.remove(p.g));
    Object.values(this.flags).forEach((f) => f.parent && f.parent.remove(f));
    this.pawns = {};
    this.flags = {};
    state.players.forEach((pl) => {
      const g = makePawn(pl);
      g.scale.setScalar(0.74);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 32),
        new THREE.MeshBasicMaterial({ color: pl.color, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      ring.visible = false;
      g.add(ring);
      this.scene.add(g);
      this.pawns[pl.id] = { g, ring, style: pl, tile: pl.position, moving: false, phase: pl.id * 1.3 };
    });
  }

  placeFlag(plantName, ownerId, state, animate = false) {
    const old = this.flags[plantName];
    if (old) { old.parent && old.parent.remove(old); delete this.flags[plantName]; }
    const sp = this.spokes[plantName];
    if (ownerId == null) {
      if (sp) { sp.material.color.copy(sp.userData.baseColor); sp.material.emissive.set('#7a5b00'); }
      return Promise.resolve();
    }
    const style = state.players[ownerId];
    const f = makeFlag(style);
    const tile = state.plants.find((p) => p.name === plantName).tile;
    const p = this.tilePos(tile);
    const d = this.inwardOf(tile);
    const t = new THREE.Vector3(-d.z, 0, d.x);
    const base = p.clone().addScaledVector(d, 0.38).addScaledVector(t, -0.36);
    f.position.copy(base);
    this.scene.add(f);
    this.flags[plantName] = f;
    if (sp) { sp.material.color.set(style.color); sp.material.emissive.set(style.color); }
    if (!animate) return Promise.resolve();
    f.position.y = base.y + 2.2;
    const a = f.position.y;
    return this.tween(0.55, (k) => {
      const bounce = k < 0.8 ? easeOut(k / 0.8) : 1 + Math.sin((k - 0.8) / 0.2 * Math.PI) * 0.04;
      f.position.y = lerp(a, base.y, Math.min(1, bounce));
    }, (x) => x);
  }

  /* ---------------- 同步到權威狀態 ---------------- */
  sync(state) {
    if (!this.built) this.buildBoard(state.board);
    const ids = Object.keys(this.pawns).map(Number);
    if (ids.length !== state.players.length || state.players.some((p, i) => !this.pawns[i] || this.pawns[i].style.color !== p.color)) {
      this.rebuildPlayers(state);
    }
    this.flushTweens();
    state.players.forEach((pl) => { this.pawns[pl.id].tile = pl.position; });
    this.layoutPawns(false);
    state.plants.forEach((pl) => this.placeFlag(pl.name, pl.owner, state, false));
    this.highlight.clear();
    this.dice.forEach((d) => { d.visible = false; });
    this.glowLights.forEach((l) => { l.intensity = 0; });
    this.setActive(state.phase === 'over' ? null : state.current);
    this.clearTransient();
  }

  clearTransient() {
    [...(this.transients || [])].forEach((o) => this.removeTransient(o));
    this.transients = [];
  }

  addTransient(o) {
    this.transients = this.transients || [];
    this.transients.push(o);
    this.scene.add(o);
    return o;
  }

  removeTransient(o) {
    o.parent && o.parent.remove(o);
    // 特效物件皆為一次性資源；移除時同步釋放 GPU 資源，避免長局累積。
    if (o.geometry) o.geometry.dispose();
    const materials = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    materials.forEach((m) => {
      if (m.map) m.map.dispose();
      m.dispose();
    });
    if (this.transients) this.transients = this.transients.filter((x) => x !== o);
  }

  setActive(pid) {
    Object.entries(this.pawns).forEach(([id, p]) => { p.ring.visible = Number(id) === pid; });
    this.activePawn = pid;
  }

  /* ---------------- 棋偶位置 ---------------- */
  computeTargets() {
    const by = {};
    Object.entries(this.pawns).forEach(([id, p]) => { (by[p.tile] = by[p.tile] || []).push(Number(id)); });
    const out = new Map();
    Object.entries(by).forEach(([tile, ids]) => {
      ids.sort((a, b) => a - b);
      const c = this.tilePos(Number(tile));
      const d = this.inwardOf(Number(tile));
      const t = new THREE.Vector3(-d.z, 0, d.x);
      ids.forEach((id, k) => {
        const off = (k - (ids.length - 1) / 2) * 0.2;
        out.set(id, c.clone().addScaledVector(d, -0.2).addScaledVector(t, off));
      });
    });
    return out;
  }

  layoutPawns(animate) {
    const targets = this.computeTargets();
    targets.forEach((to, id) => {
      const p = this.pawns[id];
      if (!p || p.moving) return;
      if (!animate || this.fast) { p.g.position.copy(to); this.faceCenter(p, to); return; }
      const from = p.g.position.clone();
      if (from.distanceTo(to) < 0.01) return;
      this.tween(0.2, (k) => p.g.position.lerpVectors(from, to, k));
    });
  }

  faceCenter(p) {
    p.g.rotation.y = 0; // 靜止時一律面向預設鏡頭（+z），方便辨識
  }

  async moveTo(pid, toTile, dur = 0.24, arc = 0.34) {
    const p = this.pawns[pid];
    p.moving = true;
    p.tile = toTile;
    const targets = this.computeTargets();
    const to = targets.get(pid);
    const from = p.g.position.clone();
    targets.forEach((tp, id) => {
      if (id === pid) return;
      const o = this.pawns[id];
      if (o.moving || this.fast) { if (!o.moving) o.g.position.copy(tp); return; }
      const f2 = o.g.position.clone();
      if (f2.distanceTo(tp) > 0.01) this.tween(0.2, (k) => o.g.position.lerpVectors(f2, tp, k));
    });
    const dx = to.x - from.x, dz = to.z - from.z;
    if (Math.hypot(dx, dz) > 0.01) p.g.rotation.y = Math.atan2(dx, dz);
    const u = p.g.userData;
    const baseScale = p.g.scale.clone();
    await this.tween(dur, (k) => {
      p.g.position.lerpVectors(from, to, k);
      p.g.position.y = lerp(from.y, to.y, k) + Math.sin(Math.PI * k) * arc;
      const sw = Math.sin(Math.PI * k) * 0.7;
      u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
      u.arms[0].rotation.x = -sw; u.arms[1].rotation.x = sw;
      // 起跳伸展、落地壓縮，讓每格移動有更清楚的卡通彈跳感。
      const squash = Math.sin(Math.PI * k);
      p.g.scale.set(baseScale.x * (1 + squash * 0.07),
        baseScale.y * (1 - squash * 0.09), baseScale.z * (1 + squash * 0.07));
    }, (x) => x);
    p.g.scale.copy(baseScale);
    u.legs.forEach((l) => { l.rotation.x = 0; });
    u.arms.forEach((a) => { a.rotation.x = 0; });
    p.moving = false;
    this.faceCenter(p, to);
  }

  async swap(aId, bId, tileA, tileB) {
    const a = this.pawns[aId], b = this.pawns[bId];
    a.moving = b.moving = true;
    a.tile = tileA; b.tile = tileB;
    const t = this.computeTargets();
    const fa = a.g.position.clone(), fb = b.g.position.clone();
    const ta = t.get(aId), tb = t.get(bId);
    const ar = a.g.rotation.y, br = b.g.rotation.y;
    const as = a.g.scale.clone(), bs = b.g.scale.clone();
    await this.tween(0.8, (k) => {
      const arc = Math.sin(Math.PI * k);
      a.g.position.lerpVectors(fa, ta, k); a.g.position.y += arc * 1.1;
      b.g.position.lerpVectors(fb, tb, k); b.g.position.y += arc * 1.1;
      a.g.rotation.y = ar + k * Math.PI * 2;
      b.g.rotation.y = br - k * Math.PI * 2;
      a.g.scale.set(as.x * (1 + arc * 0.06), as.y * (1 - arc * 0.06), as.z * (1 + arc * 0.06));
      b.g.scale.set(bs.x * (1 + arc * 0.06), bs.y * (1 - arc * 0.06), bs.z * (1 + arc * 0.06));
    });
    a.g.scale.copy(as); b.g.scale.copy(bs);
    a.moving = b.moving = false;
    this.faceCenter(a, ta); this.faceCenter(b, tb);
  }

  /* ---------------- 骰子 ---------------- */
  async rollDice(d1, d2) {
    const vals = [d1, d2];
    this.dice.forEach((d) => { d.visible = true; });
    const jobs = this.dice.map((die, i) => {
      const rest = this.diceRest[i];
      const start = new THREE.Vector3(rest.x + (i ? 2.2 : -2.2), 3.4, rest.z + 2.2);
      const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const qT = dieQuat(vals[i], (Math.random() - 0.5) * 1.2);
      const qS = new THREE.Quaternion();
      die.position.copy(start);
      return this.tween(0.95, (k) => {
        const e = easeOut(k);
        die.position.lerpVectors(start, rest, e);
        die.position.y = lerp(start.y, rest.y, e) + Math.abs(Math.sin(k * Math.PI * 2.2)) * (1 - k) * 0.7;
        qS.setFromAxisAngle(axis, (1 - k) * (1 - k) * 12);
        die.quaternion.copy(qS).multiply(qT);
      }, (x) => x);
    });
    await Promise.all(jobs);
  }

  hideDice() { this.dice.forEach((d) => { d.visible = false; }); }

  /* ---------------- 特效 ---------------- */
  floatText(text, pos, opts = {}) {
    if (this.fast) return;
    const sp = makeTextSprite(text, opts);
    sp.position.copy(pos).add(new THREE.Vector3(0, opts.rise0 ?? 0.95, 0));
    this.addTransient(sp);
    const y0 = sp.position.y;
    this.tween(1.3, (k) => {
      sp.position.y = y0 + k * 0.7;
      sp.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    }, (x) => x).then(() => this.removeTransient(sp));
  }

  ripple(pos, color = '#ffffff', delay = 0) {
    if (this.fast) return Promise.resolve();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const r = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40), mat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(pos.x, TILE_TOP + 0.03, pos.z);
    r.visible = false;
    this.addTransient(r);
    return new Promise((res) => setTimeout(res, delay * 1000)).then(() => {
      r.visible = true;
      return this.tween(0.8, (k) => { r.scale.setScalar(0.5 + k * 3.2); mat.opacity = 0.9 * (1 - k); }, (x) => x);
    }).then(() => this.removeTransient(r));
  }

  shake(amp = 0.12, dur = 0.7) {
    if (this.fast) return;
    this.tween(dur, (k) => { this.shakeAmp = amp * (1 - k); }, (x) => x).then(() => { this.shakeAmp = 0; });
  }

  jiggle(plantName, dur = 0.8, amp = 0.09) {
    const m = this.plantModels[plantName];
    if (!m || this.fast) return Promise.resolve();
    return this.tween(dur, (k) => { m.rotation.z = Math.sin(k * 18) * amp * (1 - k); }, (x) => x).then(() => { m.rotation.z = 0; });
  }

  energyBurst(pos, color = '#38bdf8') {
    if (this.fast) return Promise.resolve();
    const count = this.low ? 10 : 22;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions.set([pos.x, pos.y + 0.35, pos.z], i * 3);
      const angle = (i / count) * Math.PI * 2;
      velocities.push(new THREE.Vector3(Math.cos(angle) * 0.7, 0.7 + Math.random() * 0.7, Math.sin(angle) * 0.7));
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color, size: this.low ? 0.09 : 0.12, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const sparks = this.addTransient(new THREE.Points(geometry, material));
    return this.tween(0.85, (k) => {
      for (let i = 0; i < count; i++) {
        const v = velocities[i];
        positions[i * 3] += v.x * 0.016;
        positions[i * 3 + 1] += v.y * 0.016;
        positions[i * 3 + 2] += v.z * 0.016;
        v.y -= 0.025;
      }
      geometry.attributes.position.needsUpdate = true;
      material.opacity = 1 - k;
    }, (x) => x).then(() => this.removeTransient(sparks));
  }

  weatherGlow(plantNames, state, color) {
    if (this.fast) return Promise.resolve();
    const tiles = plantNames.slice(0, 2).map((n) => state.plants.find((p) => p.name === n).tile);
    const objs = tiles.map((ti, i) => {
      const p = this.tilePos(ti);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(p.x, TILE_TOP + 0.02, p.z);
      this.addTransient(disc);
      const light = this.glowLights[i];
      light.color.set(color);
      light.position.set(p.x, 1.1, p.z);
      return { disc, light };
    });
    return this.tween(1.3, (k) => {
      const a = Math.sin(Math.PI * k);
      objs.forEach(({ disc, light }) => { disc.material.opacity = 0.65 * a; light.intensity = 9 * a; });
    }, (x) => x).then(() => {
      objs.forEach(({ disc, light }) => { this.removeTransient(disc); light.intensity = 0; });
    });
  }

  confetti(colors) {
    if (this.fast) return;
    const n = this.low ? 40 : 160;
    const pos = new Float32Array(n * 3), vel = [], col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 3, 3 + Math.random(), (Math.random() - 0.5) * 3], i * 3);
      vel.push(new THREE.Vector3((Math.random() - 0.5) * 2.4, Math.random() * 2, (Math.random() - 0.5) * 2.4));
      const c = new THREE.Color(colors[i % colors.length]);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true }));
    this.addTransient(pts);
    this.tween(3, (k) => {
      for (let i = 0; i < n; i++) {
        vel[i].y -= 0.045;
        pos[i * 3] += vel[i].x * 0.016; pos[i * 3 + 1] += vel[i].y * 0.016; pos[i * 3 + 2] += vel[i].z * 0.016;
        if (pos[i * 3 + 1] < 0.4) { pos[i * 3 + 1] = 0.4; vel[i].set(0, 0, 0); }
      }
      g.attributes.position.needsUpdate = true;
      pts.material.opacity = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
    }, (x) => x).then(() => this.removeTransient(pts));
  }

  setHighlight(name, on) {
    if (on) this.highlight.add(name); else this.highlight.delete(name);
    if (!on && this.plantModels[name]) this.plantModels[name].userData.outline.visible = false;
  }

  pulseTile(i, color = '#ffe14d') {
    if (this.fast) return Promise.resolve();
    const p = this.tilePos(i);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    const r = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), mat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(p.x, TILE_TOP + 0.008, p.z);
    this.addTransient(r);
    return this.tween(0.7, (k) => { mat.opacity = 0.8 * (1 - k); r.scale.setScalar(1 + k * 0.15); }, (x) => x)
      .then(() => this.removeTransient(r));
  }

  /* ---------------- 相機 ---------------- */
  fitDistance(pitch, yaw, target) {
    const cam = this.fitCam;
    cam.aspect = this.camera.aspect;
    cam.fov = this.camera.fov;
    cam.updateProjectionMatrix();
    const pts = [];
    for (const x of [-6.55, 6.55]) for (const y of [0, 1.1]) for (const z of [-6.55, 6.55]) pts.push(new THREE.Vector3(x, y, z));
    const v = new THREE.Vector3();
    let lo = 4, hi = 90;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      cam.position.set(
        target.x + mid * Math.sin(yaw) * Math.cos(pitch),
        target.y + mid * Math.sin(pitch),
        target.z + mid * Math.cos(yaw) * Math.cos(pitch));
      cam.lookAt(target);
      cam.updateMatrixWorld(true);
      const ok = pts.every((p) => { v.copy(p).project(cam); return Math.abs(v.x) <= 0.97 && Math.abs(v.y) <= 0.97; });
      if (ok) hi = mid; else lo = mid;
    }
    return hi;
  }

  viewParams(mode) {
    const target = new THREE.Vector3(0, 0.3, 0.1);
    if (mode === 'top') {
      const pitch = THREE.MathUtils.degToRad(88), yaw = 0;
      return { tx: 0, ty: 0.3, tz: 0, yaw, pitch, dist: this.fitDistance(pitch, yaw, new THREE.Vector3(0, 0.3, 0)) };
    }
    const pitch = Math.PI / 4, yaw = 0;
    return { tx: target.x, ty: target.y, tz: target.z, yaw, pitch, dist: this.fitDistance(pitch, yaw, target) };
  }

  async tweenRig(to, dur) {
    const from = { ...this.rig };
    await this.tween(dur, (k) => {
      for (const key of ['tx', 'ty', 'tz', 'yaw', 'pitch', 'dist']) this.rig[key] = lerp(from[key], to[key], k);
    });
  }

  setView(mode, dur = 0.4) {
    this.mode = mode;
    this.baseMode = mode;
    return this.tweenRig(this.viewParams(mode), dur);
  }

  closeup(tileIndex, dur = 0.55) {
    return this.focusTiles([tileIndex], dur);
  }

  // 對單一或多個事件目標取景；依目標間距調整距離，避免災害事件只拍到其中一座電廠。
  focusTiles(tileIndices, dur = 0.65) {
    const valid = [...new Set(tileIndices)].filter((i) => Number.isInteger(i) && i >= 0 && i < BOARD_SIZE);
    if (!valid.length) return Promise.resolve();
    const points = valid.map((i) => this.tilePos(i));
    const target = points.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
    let spread = 0;
    for (const p of points) spread = Math.max(spread, p.distanceTo(target));
    const pitch = THREE.MathUtils.degToRad(43);
    const yaw = Math.atan2(target.x, target.z) * 0.22;
    const dist = THREE.MathUtils.clamp(5.8 + spread * 1.35, 5.8, 10.5);
    this.mode = 'close';
    return this.tweenRig({ tx: target.x, ty: 0.42, tz: target.z, yaw, pitch, dist }, dur);
  }

  backToBase(dur = 0.4) {
    return this.setView(this.baseMode || 'iso', dur);
  }

  async opening() {
    const base = this.viewParams('iso');
    this.mode = 'iso';
    this.baseMode = 'iso';
    Object.assign(this.rig, { ...base, dist: base.dist * 1.5, yaw: 0.7, pitch: THREE.MathUtils.degToRad(26) });
    await this.tweenRig(base, 2.4);
  }

  applyRig() {
    const r = this.rig;
    const sx = this.shakeAmp ? (Math.random() - 0.5) * this.shakeAmp : 0;
    const sy = this.shakeAmp ? (Math.random() - 0.5) * this.shakeAmp : 0;
    this.camera.position.set(
      r.tx + r.dist * Math.sin(r.yaw) * Math.cos(r.pitch) + sx,
      r.ty + r.dist * Math.sin(r.pitch) + sy,
      r.tz + r.dist * Math.cos(r.yaw) * Math.cos(r.pitch));
    this.camera.lookAt(r.tx, r.ty, r.tz);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitCam.aspect = w / h;
    this.fitCam.updateProjectionMatrix();
    if (this.mode === 'iso' || this.mode === 'top') {
      Object.assign(this.rig, this.viewParams(this.mode));
    }
  }

  setQuality(low) {
    this.low = low;
    this.renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.key.shadow.mapSize.set(low ? 512 : 2048, low ? 512 : 2048);
    if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    this.dust.visible = !low;
    this.backdrop.visible = !low;
    if (this.clouds) this.clouds.visible = !low;
    if (this.island) this.island.visible = !low;
    if (this.decor) this.decor.visible = !low;
    this.resize();
  }

  /* ---------------- 動畫迴圈 ---------------- */
  tween(dur, fn, ease = easeInOut) {
    if (this.fast || dur <= 0) { fn(1); return Promise.resolve(); }
    return new Promise((res) => { this.tweens.push({ t0: performance.now(), dur: dur * 1000, fn, ease, res }); });
  }

  flushTweens() {
    const list = this.tweens;
    this.tweens = [];
    list.forEach((t) => { t.fn(1); t.res(); });
  }

  setFast(f) {
    this.fast = f;
    if (f) this.flushTweens();
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const t = now / 1000;
    this.frameDelta = Math.min(0.05, Math.max(0, (now - (this.lastFrame || now)) / 1000));
    this.lastFrame = now;
    const list = this.tweens;
    this.tweens = [];
    for (const tw of list) {
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      tw.fn(tw.ease(k));
      if (k >= 1) tw.res(); else this.tweens.push(tw);
    }
    this.idle(t);
    this.applyRig();
    this.renderer.render(this.scene, this.camera);
  }

  idle(t) {
    Object.values(this.pawns).forEach((p) => {
      if (p.moving) return;
      const u = p.g.userData;
      const s = Math.sin(t * 2 + p.phase);
      u.arms[0].rotation.x = s * 0.1; u.arms[1].rotation.x = -s * 0.1;
      u.head.position.y = 0.72 + Math.sin(t * 2.4 + p.phase) * 0.012;
      p.ring.rotation.z = t;
    });
    Object.values(this.flags).forEach((f, i) => { f.userData.cloth.rotation.y = Math.sin(t * 3 + i) * 0.35; });
    Object.values(this.plantModels).forEach((m) => {
      m.userData.spin.forEach((s) => {
        if (s.axis === 'z') s.obj.rotation.z = t * s.speed;
        else s.obj.position.y = s.base + Math.sin(t * s.speed * 2) * 0.03;
      });
      const o = m.userData.outline;
      if (this.highlight.has(m.userData.name)) {
        o.visible = true;
        o.material.opacity = 0.55 + 0.45 * Math.sin(t * 7);
      }
    });
    if (this.hubTop) this.hubTop.material.emissiveIntensity = 1 + Math.sin(t * 3) * 0.4;
    if (this.headquarters && this.headquarters.userData.ring) this.headquarters.userData.ring.rotation.z = t * 0.45;
    if (this.dust.visible) {
      const a = this.dust.geometry.attributes.position;
      const k = (this.frameDelta || 1 / 60) * 60; // 以時間差換算，並受影格上限約束
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + 0.003 * k;
        if (y > 5.5) y = 0.5;
        a.setY(i, y);
        a.setX(i, a.getX(i) + Math.sin(t + i) * 0.0008 * k);
      }
      a.needsUpdate = true;
    }
  }
}
