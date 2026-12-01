import { World } from './scene.js';
import { Director } from './director.js';
import { Hud } from './hud.js';
import { api, uid } from './api.js';

const $ = (id) => document.getElementById(id);
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const world = new World($('canvasWrap'));
const hud = new Hud();
const director = new Director(world, hud);
const S = { gameId: null, state: null, busy: false };

function setBusy(b) {
  S.busy = b;
  hud.setBusy(b);
}

/* ---------- 開局 / 重新開局 / 續玩 ---------- */
async function begin(resp, { opening = true } = {}) {
  S.gameId = resp.game_id;
  try { sessionStorage.setItem('powerGameId', S.gameId); } catch (e) { /* 無痕模式 */ }
  S.state = resp.state;
  hud.clearLog();
  hud.selectedPlant = null;
  hud.ledgerRows = [];
  world.sync(resp.state);
  hud.render(resp.state);
  fillRules(resp.state);
  setBusy(true);
  if (opening) {
    const cam = world.opening();            // 開場鏡頭最多約 3 秒，可跳過
    await director.play(resp.events, resp.state, resp.state);
    await cam;
  } else {
    hud.log('已接續上一局遊戲。', 'info');
  }
  if (resp.state.phase !== 'over') world.setActive(resp.state.current);
  hud.render(resp.state);
  setBusy(false);
  focusPrimary();
}

async function newGame(cfg) {
  setBusy(true);
  const r = await api.newGame(cfg);
  if (!r.ok) { setBusy(false); hud.toast(r.error.message); $('setupDlg').showModal(); return; }
  await begin(r);
}

async function restart() {
  if (!S.gameId) return;
  $('rankDlg').open && $('rankDlg').close();
  setBusy(true);
  const r = await api.restart(S.gameId);
  if (!r.ok) { setBusy(false); hud.toast(r.error.message); $('setupDlg').showModal(); return; }
  await begin(r);
}

/* ---------- 提交動作：鎖定重複點擊，錯誤後以權威狀態恢復 ---------- */
async function act(action) {
  if (S.busy || !S.state || S.state.phase === 'over' || !action) return;
  setBusy(true);
  const { label, ...payload } = action;
  const body = { ...payload, player_id: S.state.current, expected_version: S.state.version, action_id: uid() };
  const r = await api.action(S.gameId, body);
  if (r.ok && !r.duplicate) {
    const prev = S.state;
    await director.play(r.events, prev, r.state);
    S.state = r.state;
    if (r.state.phase !== 'over') world.setActive(r.state.current);
  } else if (r.ok && r.duplicate) {
    S.state = r.state;
    world.sync(r.state);
    hud.render(r.state);
  } else {
    // 被拒絕的動作：只顯示原因，不播放成功演出
    hud.toast(r.error ? r.error.message : '操作失敗');
    if (r.state) {
      S.state = r.state;
      world.sync(r.state);
      hud.render(r.state);
    } else if (r.error && r.error.code === 'network') {
      const s = await api.state(S.gameId);
      if (s.ok) { S.state = s.state; world.sync(s.state); hud.render(s.state); }
    }
  }
  setBusy(false);
  hud.render(S.state);
  focusPrimary();
}

function focusPrimary() {
  const b = $('actions').querySelector('button.primary') || $('actions').querySelector('button');
  if (b && !document.querySelector('dialog[open]') && document.activeElement === document.body) b.focus({ preventScroll: true });
}

hud.onAction = act;
hud.onRestart = restart;
hud.onPlantSelect = (name) => {
  if (!S.state) return;
  const pl = S.state.plants.find((p) => p.name === name);
  world.pulseTile(pl.tile, '#7dd3fc');
  world.setHighlight(name, true);
  setTimeout(() => world.setHighlight(name, false), 2200);
  if (director.auto && !S.busy) { world.closeup(pl.tile, 0.4); setTimeout(() => !S.busy && world.backToBase(0.4), 2200); }
};

/* ---------- 工具列 ---------- */
function setPressed(btn, on, label) {
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = label;
}
$('btnView').addEventListener('click', () => {
  const next = world.baseMode === 'top' ? 'iso' : 'top';
  world.setView(next, 0.4);
  $('btnView').textContent = next === 'top' ? '視角：俯視（點擊切回全景）' : '視角：全景斜俯視（點擊切俯視）';
});
$('btnAuto').addEventListener('click', () => {
  director.auto = !director.auto;
  setPressed($('btnAuto'), director.auto, `自動運鏡：${director.auto ? '開' : '關'}`);
  if (!director.auto && world.mode === 'close') world.backToBase(0.4);
});
$('btnSkip').addEventListener('click', () => director.skip());
$('btnLow').addEventListener('click', () => {
  const on = $('btnLow').getAttribute('aria-pressed') !== 'true';
  world.setQuality(on);
  setPressed($('btnLow'), on, `低效能模式：${on ? '開' : '關'}`);
});
$('btnRules').addEventListener('click', () => { fillRules(S.state); $('rulesDlg').showModal(); });
$('btnNew').addEventListener('click', () => $('setupDlg').showModal());
$('canvasWrap').addEventListener('dblclick', () => director.skip());

document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('btnRankRestart').addEventListener('click', restart);

/* ---------- 開局表單 ---------- */
function renderNameInputs() {
  const n = Number($('playerCount').value);
  const wrap = $('nameInputs');
  const old = [...wrap.querySelectorAll('input')].map((i) => i.value);
  wrap.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const l = document.createElement('label');
    l.append(`玩家 ${i + 1} 名稱 `);
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 12;
    input.placeholder = `玩家${i + 1}`;
    input.value = old[i] || '';
    l.appendChild(input);
    wrap.appendChild(l);
  }
}
$('playerCount').addEventListener('change', renderNameInputs);
renderNameInputs();
$('setupDlg').addEventListener('cancel', (e) => { if (!S.state) e.preventDefault(); });
$('btnStart').addEventListener('click', async () => {
  const names = [...$('nameInputs').querySelectorAll('input')].map((i) => i.value.trim());
  const filled = names.map((n, i) => n || `玩家${i + 1}`);
  if (new Set(filled).size !== filled.length) { $('setupErr').textContent = '玩家名稱不可重複。'; return; }
  $('setupErr').textContent = '';
  $('setupDlg').close();
  await newGame({
    players: filled,
    start_power: Number($('startPower').value),
    buy_fail_skips_turn: $('buyFailSkip').checked,
  });
});

/* ---------- 規則視窗內容 ---------- */
function fillRules(state) {
  $('rulesNotes').innerHTML = (state ? state.rules_notes : []).map((n) => `<li>${escHtml(n)}</li>`).join('');
  $('verNote').textContent = state
    ? `目前配置：起始電力 ${state.config.start_power}${state.config.start_power ? '（測試配置，來源未指定）' : '（與程式一致）'}；買不起電廠${state.config.buy_fail_skips_turn ? '停一回合（舊版行為）' : '不罰停（improved 版）'}。`
    : '';
}

/* ---------- 鍵盤：Space/Enter 主要動作，1-4 選項，Y/N 購買，V 視角，S 跳過，C 運鏡 ---------- */
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (['input', 'select', 'textarea'].includes(tag)) return;
  const k = e.key.toLowerCase();
  if (k === 'v') { $('btnView').click(); return; }
  if (k === 's') { director.skip(); return; }
  if (k === 'c') { $('btnAuto').click(); return; }
  if (S.busy || !S.state) return;
  const legal = S.state.legal_actions || [];
  if ((k === ' ' || k === 'enter') && e.target === document.body && legal[0] && legal[0].type === 'roll') { e.preventDefault(); act(legal[0]); return; }
  if (k === 'y' || k === 'n') {
    const a = legal.find((x) => x.type === 'buy' && x.buy === (k === 'y'));
    if (a) act(a);
    return;
  }
  if (/^[1-5]$/.test(k)) {
    const a = legal[Number(k) - 1];
    if (a && (a.type === 'choose_move' || a.type === 'exchange')) act(a);
  }
});

/* ---------- 背景分頁恢復：立即對齊最新狀態 ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  world.flushTweens();
  if (!S.busy && S.state) { world.sync(S.state); hud.render(S.state); }
});

/* ---------- 啟動：嘗試續玩，否則顯示開局視窗 ---------- */
(async function init() {
  let id = null;
  try { id = sessionStorage.getItem('powerGameId'); } catch (e) { /* ignore */ }
  if (id) {
    const r = await api.state(id);
    if (r.ok) { await begin(r, { opening: false }); fillRules(r.state); return; }
  }
  fillRules(null);
  $('setupDlg').showModal();
})();

window.__app = { world, hud, director, S, act };
