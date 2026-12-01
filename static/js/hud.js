import { PLANT_META } from './models.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Hud {
  constructor() {
    this.busy = false;
    this.state = null;
    this.selectedPlant = null;
    this.ledgerRows = [];
    this.onAction = () => {};
    this.onPlantSelect = () => {};
    this.toastTimer = null;
    this.els = {
      round: $('roundNum'), total: $('roundTotal'), cur: $('curName'), phase: $('curPhase'),
      players: $('players'), grid: $('gridSvg'), plantTable: $('plantTable'), plantDetail: $('plantDetail'),
      weather: $('weatherList'), tax: $('taxInfo'), ledger: $('ledgerList'), actions: $('actions'),
      status: $('status'), log: $('logList'), toast: $('toast'), diceText: $('diceText'),
    };
  }

  /* ---------- 主要渲染 ---------- */
  render(state) {
    this.state = state;
    this.ledgerRows = state.ledger.map((l) => ({ ...l, tax: l.reason === '碳稅' }));
    this.draw(state, false);
  }

  renderLive(live) {
    this.state = live;
    this.draw(live, true);
  }

  draw(s, live) {
    this.renderTop(s);
    this.renderPlayers(s);
    this.renderGrid(s);
    this.renderPlantTable(s);
    this.renderPlantDetail(s);
    this.renderWeather(s);
    this.renderLedger();
    this.renderDice(s);
    if (live) this.renderActions(null, s, true); else this.renderActions(s.legal_actions, s, false);
    this.renderStatus(s, live);
  }

  renderTop(s) {
    this.els.round.textContent = s.round;
    this.els.total.textContent = s.total_rounds;
    const p = s.players[s.current];
    this.els.cur.innerHTML = s.phase === 'over'
      ? '遊戲結束'
      : `<span class="sym" style="color:${p.color}">${p.symbol}</span> ${esc(p.name)}`;
    const text = { roll: '擲骰', choose_move: '選擇移動', buy: '購買決策', exchange: '選擇交換對象', moving: '移動中', over: '結算' }[s.phase] || '';
    this.els.phase.textContent = text ? `（階段：${text}）` : '';
  }

  renderPlayers(s) {
    this.els.players.innerHTML = s.players.map((p) => {
      const cur = s.phase !== 'over' && p.id === s.current;
      const badges = [
        cur ? '<span class="badge now">行動中</span>' : '',
        p.skip_turn ? '<span class="badge warn">下回合停</span>' : '',
        p.custom_move ? '<span class="badge info">自選權</span>' : '',
      ].join('');
      const plants = p.plants.length
        ? p.plants.map((n) => `<span class="chip" style="border-color:${PLANT_META[n].color}">${PLANT_META[n].icon}${n}</span>`).join('')
        : '<span class="muted">尚無電廠</span>';
      const tile = s.board[p.position];
      return `<li class="pcard${cur ? ' current' : ''}" style="--pc:${p.color}">
        <div class="prow"><span class="sym" style="color:${p.color}" aria-hidden="true">${p.symbol}</span>
          <strong>${esc(p.name)}</strong> ${badges}</div>
        <div class="power"><b>${p.power}</b> 電力</div>
        <div class="muted small">位置：第 ${p.position} 格・${esc(tile.name)}</div>
        <div class="chips">${plants}</div></li>`;
    }).join('');
  }

  renderGrid(s) {
    const cx = 140, cy = 98, rx = 108, ry = 66;
    const n = s.plants.length;
    let edges = '', nodes = '';
    s.plants.forEach((pl, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
      const meta = PLANT_META[pl.name];
      const owner = pl.owner != null ? s.players[pl.owner] : null;
      edges += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="edge${owner ? ' on' : ''}" ${owner ? `style="stroke:${owner.color}"` : ''}/>`;
      const label = `${pl.name}電廠，建置費 ${pl.price}，收益 ${pl.income}，${owner ? '由 ' + owner.name + ' 擁有' : '無人擁有'}`;
      nodes += `<g class="node${this.selectedPlant === pl.name ? ' sel' : ''}" data-plant="${pl.name}" tabindex="0" role="button" aria-label="${esc(label)}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
        <circle r="17" fill="${meta.color}" ${owner ? `stroke="${owner.color}" stroke-width="4"` : 'stroke="#fff" stroke-width="2"'}/>
        <text class="ico" y="5" text-anchor="middle">${meta.icon}</text>
        <text class="nm" y="31" text-anchor="middle">${pl.name}</text>
        ${owner ? `<text class="own" x="14" y="-11" text-anchor="middle" fill="${owner.color}">${owner.symbol}</text>` : ''}</g>`;
    });
    this.els.grid.innerHTML = `<defs><radialGradient id="hubg"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#f2a900"/></radialGradient></defs>
      ${edges}<circle cx="${cx}" cy="${cy}" r="20" fill="url(#hubg)" stroke="#fff" stroke-width="2"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" class="hub">電網</text>${nodes}`;
    this.els.grid.querySelectorAll('[data-plant]').forEach((g) => {
      const pick = () => this.selectPlant(g.dataset.plant);
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
  }

  renderPlantTable(s) {
    this.els.plantTable.innerHTML = s.plants.map((pl) => {
      const o = pl.owner != null ? s.players[pl.owner] : null;
      return `<tr><td><button class="link" data-plant="${pl.name}">${PLANT_META[pl.name].icon} ${pl.name}</button></td>
        <td>${pl.price}</td><td>${pl.income}</td>
        <td>${o ? `<span style="color:${o.color}">${o.symbol}</span> ${esc(o.name)}` : '<span class="muted">—</span>'}</td></tr>`;
    }).join('');
    this.els.plantTable.querySelectorAll('[data-plant]').forEach((b) => b.addEventListener('click', () => this.selectPlant(b.dataset.plant)));
  }

  selectPlant(name) {
    this.selectedPlant = name;
    if (this.state) { this.renderGrid(this.state); this.renderPlantDetail(this.state); }
    this.onPlantSelect(name);
  }

  renderPlantDetail(s) {
    const name = this.selectedPlant;
    if (!name) { this.els.plantDetail.innerHTML = '<span class="muted">點選電廠圖示或表格，查看建置費與收益，並在 3D 場景中標出位置。</span>'; return; }
    const pl = s.plants.find((p) => p.name === name);
    const meta = PLANT_META[name];
    const o = pl.owner != null ? s.players[pl.owner] : null;
    this.els.plantDetail.innerHTML = `<strong>${meta.icon} ${name}電廠</strong>（第 ${pl.tile} 格）<br>
      建置費 <b>${pl.price}</b>｜基本收益 <b>${pl.income}</b><br>
      收益公式：基本值 ${pl.income} × 天氣倍率<br>
      <span class="small">天氣：${meta.weather}</span><br>
      持有者：${o ? `<span style="color:${o.color}">${o.symbol}</span> ${esc(o.name)}` : '無人擁有'}`;
  }

  renderWeather(s) {
    const rows = s.players.map((p) => {
      const eff = p.effects.length
        ? p.effects.map((e) => `<li>${esc(e.text)}</li>`).join('')
        : '<li class="muted">無待生效天氣</li>';
      return `<div class="wrow"><span style="color:${p.color}">${p.symbol}</span> <strong>${esc(p.name)}</strong><ul>${eff}</ul></div>`;
    }).join('');
    this.els.weather.innerHTML = rows;
    const fire = s.plants.find((p) => p.name === '火力');
    const o = fire.owner != null ? s.players[fire.owner] : null;
    this.els.tax.innerHTML = `碳稅格：<b>火力電廠</b>擁有者支付 <b>${s.carbon_tax}</b> 電力（目前：${o ? esc(o.name) : '無人擁有，免繳'}）。電力不足時不扣、下回合停一次；支付後剩餘低於 50 也停一次。`;
  }

  addLedger(row) {
    this.ledgerRows.push(row);
    this.ledgerRows = this.ledgerRows.slice(-12);
    this.renderLedger();
  }

  renderLedger() {
    this.els.ledger.innerHTML = this.ledgerRows.slice().reverse().map((l) => `
      <li class="${l.tax ? 'tax' : l.delta >= 0 ? 'gain' : 'loss'}">
        <span class="lr">R${l.round}</span> <span class="ln">${esc(l.name)}</span>
        <span class="lw">${esc(l.reason)}</span>
        <b class="ld">${l.delta > 0 ? '+' : ''}${l.delta}</b></li>`).join('') || '<li class="muted">尚無收支</li>';
  }

  renderDice(s) {
    this.els.diceText.textContent = s.last_dice ? `最近一次擲骰：${s.last_dice[0]}、${s.last_dice[1]}（合計 ${s.last_dice[0] + s.last_dice[1]}）` : '尚未擲骰';
  }

  /* ---------- 動作按鈕與狀態列 ---------- */
  renderActions(actions, s, live) {
    const box = this.els.actions;
    if (live || !actions) { box.innerHTML = '<span class="muted">演出中…（可按「跳過動畫」）</span>'; return; }
    if (s.phase === 'over') { box.innerHTML = '<button class="primary" data-restart>再玩一局</button>'; this.bindActions(); return; }
    box.innerHTML = actions.map((a, i) => `<button class="${i === 0 && a.type !== 'exchange' ? 'primary' : ''}" data-i="${i}" ${this.busy ? 'disabled' : ''}>
      ${esc(a.label)}<kbd>${this.keyHint(a, i, s)}</kbd></button>`).join('');
    this.legal = actions;
    this.bindActions();
  }

  keyHint(a, i, s) {
    if (a.type === 'roll') return '空白';
    if (a.type === 'buy') return a.buy ? 'Y' : 'N';
    return String(i + 1);
  }

  bindActions() {
    this.els.actions.querySelectorAll('button[data-i]').forEach((b) => {
      b.addEventListener('click', () => { const a = this.legal[Number(b.dataset.i)]; this.onAction(a); });
    });
    const r = this.els.actions.querySelector('[data-restart]');
    if (r) r.addEventListener('click', () => this.onRestart && this.onRestart());
  }

  setBusy(b) {
    this.busy = b;
    this.els.actions.querySelectorAll('button[data-i]').forEach((x) => { x.disabled = b; });
    document.body.classList.toggle('is-busy', b);
  }

  renderStatus(s, live) {
    const p = s.players[s.current];
    let t = '';
    if (live) t = '動畫播放中…';
    else if (s.phase === 'roll') t = `輪到 ${p.name}：請擲骰子。`;
    else if (s.phase === 'choose_move') t = `${p.name} 擁有自選權：請選擇第一顆、第二顆或總和作為移動步數。`;
    else if (s.phase === 'buy') {
      const pl = s.plants.find((x) => x.name === s.pending.plant);
      t = `${p.name} 站在${pl.name}電廠：花 ${pl.price} 電力購買？（目前 ${p.power}）`;
    } else if (s.phase === 'exchange') t = `${p.name}：請選擇要交換位置的玩家。`;
    else if (s.phase === 'over') t = `遊戲結束：${s.winners.length === 1 ? s.winners[0] + ' 獲勝' : '平手 ' + s.winners.join('、')}`;
    this.els.status.textContent = t;
  }

  /* ---------- 日誌、提示、排行 ---------- */
  log(text, cls = '') {
    const li = document.createElement('li');
    li.className = cls;
    li.textContent = text;
    this.els.log.appendChild(li);
    while (this.els.log.children.length > 200) this.els.log.removeChild(this.els.log.firstChild);
    this.els.log.scrollTop = this.els.log.scrollHeight;
  }

  clearLog() { this.els.log.innerHTML = ''; }

  toast(msg, kind = 'error') {
    const t = this.els.toast;
    t.textContent = msg;
    t.className = `show ${kind}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { t.className = ''; }, 4200);
  }

  showRanking(scores, winners, players) {
    const list = $('rankList');
    const sym = Object.fromEntries(players.map((p) => [p.name, p]));
    list.innerHTML = scores.map((s, i) => {
      const p = sym[s.name];
      const win = winners.includes(s.name);
      return `<li class="${win ? 'win' : ''}"><span class="rk">${win ? '🏆' : i + 1}</span>
        <span style="color:${p.color}">${p.symbol}</span> <strong>${esc(s.name)}</strong>
        <b class="rp">${s.power} 電力</b></li>`;
    }).join('');
    $('rankTitle').textContent = winners.length === 1 ? `恭喜 ${winners[0]} 獲勝！` : `平手！共同獲勝：${winners.join('、')}`;
    const dlg = $('rankDlg');
    if (!dlg.open) dlg.showModal();
  }
}
