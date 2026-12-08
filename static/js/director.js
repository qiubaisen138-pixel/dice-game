/* 事件導演：固定依「確認動作 → 突顯作用對象 → 播放移動或揭示 → 固定結果 → 恢復操作」。
 * 動畫停點、資源變更與終局一律以伺服器回傳為準；跳過或背景分頁恢復時直接對齊最新狀態。 */

const WEATHER_COLOR = { 晴天: '#ffd36b', 陰天: '#7c8da1', 背風: '#9fe5e8', 季風: '#7bb4ff' };
const POS = '#bbf7d0';
const NEG = '#fecaca';

export class Director {
  constructor(world, hud) {
    this.world = world;
    this.hud = hud;
    this.auto = true;
    this.speed = 1;
    this.busy = false;
  }

  sleep(sec) {
    if (this.world.fast) return Promise.resolve();
    return new Promise((r) => setTimeout(r, (sec * 1000) / this.speed));
  }

  skip() {
    if (this.busy) this.world.setFast(true);
  }

  async play(events, prev, final) {
    this.busy = true;
    const live = JSON.parse(JSON.stringify(prev));
    try {
      for (const ev of events) {
        await this.handle(ev, live);
      }
    } finally {
      this.world.setFast(false);
      this.busy = false;
      // 無論動畫是否完整播完，最後都以伺服器狀態為準
      this.world.sync(final);
      this.hud.render(final);
    }
  }

  async handle(ev, live) {
    const w = this.world, h = this.hud;
    const name = (id) => (live.players[id] ? live.players[id].name : '?');
    const pawnPos = (id) => w.pawns[id].g.position.clone();
    const closeup = (tile) => { if (this.auto && !w.fast) w.closeup(tile, 0.4); };
    const refresh = () => h.renderLive(live);

    switch (ev.type) {
      case 'order_roll':
        h.log(`順序擲骰：${ev.name} 擲出 ${ev.dice[0]}、${ev.dice[1]}，總和 ${ev.total}`);
        break;
      case 'order_result':
        h.log(`遊戲順序：${ev.order.map((n, i) => `${i + 1}. ${n}`).join('　')}`, 'turn');
        break;
      case 'turn_start':
        live.current = ev.player; live.round = ev.round;
        w.setActive(ev.player);
        h.log(`—— 第 ${ev.round} 回合・${name(ev.player)} ——`, 'turn');
        refresh();
        await this.sleep(0.12);
        break;
      case 'skip_turn':
        live.players[ev.player].skip_turn = false;
        w.floatText('本回合停一次', pawnPos(ev.player), { bg: 'rgba(100,116,139,.92)' });
        h.log(`${name(ev.player)} 本回合不能移動。`, 'warn');
        refresh();
        await this.sleep(0.7);
        break;
      case 'dice':
        await w.rollDice(ev.dice[0], ev.dice[1]);
        live.last_dice = ev.dice;
        h.log(`${name(ev.player)} 擲出 ${ev.dice[0]}、${ev.dice[1]}（合計 ${ev.dice[0] + ev.dice[1]}）`);
        refresh();
        await this.sleep(0.3);
        break;
      case 'custom_prompt':
        h.log(`${name(ev.player)} 擁有自選移動權：請選擇第一顆、第二顆或總和。`, 'info');
        break;
      case 'custom_used':
        live.players[ev.player].custom_move = false;
        h.log(`選擇${['', '第一顆骰子', '第二顆骰子', '兩顆總和'][ev.choice]}，移動 ${ev.steps} 格，自選權已使用。`);
        break;
      case 'move_plan':
        h.log(`${name(ev.player)} 移動 ${ev.steps} 格（第 ${ev['from']} 格 → 第 ${ev.to} 格）`);
        break;
      case 'step':
        await w.moveTo(ev.player, ev.pos, ev.of > 8 ? 0.15 : 0.21);
        live.players[ev.player].position = ev.pos;
        break;
      case 'passed_start':
        w.floatText('經過起點（無獎勵）', pawnPos(ev.player), { bg: 'rgba(71,85,105,.9)', size: 34 });
        h.log('經過起點，不獲得額外電力。');
        break;
      case 'land':
        h.log(`${name(ev.player)} 踩到：${ev.tile}（第 ${ev.pos} 格）`);
        w.pulseTile(ev.pos);
        if (ev.ttype === 'plant') w.setHighlight(ev.tile, true);
        if (ev.ttype !== 'normal') closeup(ev.pos);
        await this.sleep(0.32);
        break;
      case 'power': {
        const p = live.players[ev.player];
        p.power = ev.after;
        const d = ev.after - ev.before;
        const sign = d > 0 ? '+' : '';
        const isTax = ev.reason === '碳稅';
        const label = isTax ? `碳稅 ${d}` : `${sign}${d}`;
        w.floatText(label, pawnPos(ev.player), { color: d >= 0 ? POS : NEG, bg: isTax ? 'rgba(120,53,15,.95)' : 'rgba(15,23,42,.88)' });
        if (d > 0) w.energyBurst(pawnPos(ev.player), '#38bdf8');
        let note = '';
        if (d !== ev.requested) note = `（要求 ${ev.requested}，電力最低為 0）`;
        h.log(`${name(ev.player)} ${ev.reason}：${ev.before} → ${ev.after}（${sign}${d}）${note}`, isTax ? 'tax' : d >= 0 ? 'gain' : 'loss');
        h.addLedger({ round: live.round, name: name(ev.player), reason: ev.reason, delta: d, after: ev.after, tax: isTax });
        refresh();
        await this.sleep(0.38);
        break;
      }
      case 'income': {
        const tile = live.plants.find((x) => x.name === ev.plant).tile;
        const pos = w.tilePos(tile);
        w.floatText(`${ev.plant} ${ev.formula} = +${ev.amount}`, pos, { size: 34, bg: 'rgba(14,116,144,.95)', rise0: 0.85 });
        w.energyBurst(pos, '#67e8f9');
        w.pulseTile(tile, '#7dd3fc');
        h.log(`${name(ev.player)} 的${ev.plant}電廠發電：基本值 ${ev.base} × 天氣 ${ev.mult}（${ev.weather || '無天氣效果'}）= ${ev.amount}`, 'gain');
        if (ev.weather) {
          // 發電事件的待生效天氣已由後端全域狀態消耗；refresh() 會同步最新狀態。
          live.weather_effects = live.weather_effects || [];
          const usedKey = { 晴天: '太陽能', 陰天: '太陽能', 背風: '風力', 季風: '風力或洋流' }[ev.weather] || null;
          if (usedKey) live.weather_effects = live.weather_effects.filter((e) => e.key !== usedKey);
        }
        refresh();
        await this.sleep(0.4);
        break;
      }
      case 'weather_set': {
        // 天氣狀態由伺服器 view.weather_effects 統一管理，所有玩家共用。
        live.weather_effects = live.weather_effects || [];
        const targetKeys = ev.weather === '晴天' || ev.weather === '陰天' ? ['太陽能'] : ev.weather === '背風' ? ['風力', '風力或洋流'] : ['風力', '風力或洋流'];
        live.weather_effects = live.weather_effects.filter((e) => !targetKeys.some((k) => e.key === k));
        const labels = { 晴天: '下次太陽能收益 ×2（晴天）', 陰天: '下次太陽能收益 ×0（陰天）', 背風: '下次風力收益 ×0（背風）', 季風: '下次風力或洋流收益 ×2（季風）' };
        const key = ev.weather === '晴天' || ev.weather === '陰天' ? '太陽能' : ev.weather === '季風' ? '風力或洋流' : '風力';
        const value = ev.weather === '晴天' || ev.weather === '季風' ? 'double' : 'zero';
        live.weather_effects.push({ key, value, text: labels[ev.weather] || ev.text });
        h.log(ev.text, 'info');
        refresh();
        if (this.auto && !w.fast && ev.plants?.length) {
          const tiles = ev.plants.map((n) => live.plants.find((x) => x.name === n)?.tile).filter(Number.isInteger);
          await w.focusTiles(tiles, 0.5);
        }
        await w.weatherGlow(ev.plants, live, WEATHER_COLOR[ev.weather] || '#ffffff');
        if (this.auto && !w.fast) await w.backToBase(0.5);
        await this.sleep(0.1);
        break;
      }
      case 'buy_prompt':
        h.log(`${live.players[ev.player].name} 可花費 ${ev.price} 電力購買${ev.plant}電廠。`, 'info');
        await this.sleep(0.2);
        break;
      case 'buy_blocked':
        w.floatText('電力不足，無法購買', pawnPos(ev.player), { bg: 'rgba(100,116,139,.92)' });
        h.log(`${name(ev.player)} 電力 ${ev.power} 不足 ${ev.price}，無法購買${ev.plant}電廠。`, 'warn');
        await this.sleep(0.6);
        break;
      case 'buy': {
        live.plants.find((x) => x.name === ev.plant).owner = ev.player;
        h.log(`${name(ev.player)} 成功購買${ev.plant}電廠！`, 'gain');
        await w.placeFlag(ev.plant, ev.player, live, true);
        const plantTile = live.plants.find((x) => x.name === ev.plant).tile;
        w.pulseTile(plantTile, live.players[ev.player].color);
        w.energyBurst(w.tilePos(plantTile), live.players[ev.player].color);
        refresh();
        await this.sleep(0.35);
        break;
      }
      case 'buy_declined':
        h.log(`${name(ev.player)} 選擇不購買${ev.plant}電廠。`);
        break;
      case 'plant_foreign':
        h.log(`${ev.plant}電廠由 ${name(ev.owner)} 擁有，沒有額外效果。`);
        await this.sleep(0.3);
        break;
      case 'plant_lost': {
        const pl = live.plants.find((x) => x.name === ev.plant);
        pl.owner = null;
        const f = w.flags[ev.plant];
        w.floatText(`失去${ev.plant}（${ev.cause}）`, w.tilePos(pl.tile), { bg: 'rgba(127,29,29,.95)', size: 34 });
        if (f && !w.fast) await w.tween(0.4, (k) => f.scale.setScalar(1 - k * 0.98), (x) => x);
        w.placeFlag(ev.plant, null, live, false);
        h.log(`${name(ev.player)} 失去${ev.plant}電廠！`, 'loss');
        refresh();
        await this.sleep(0.25);
        break;
      }
      case 'exchange_prompt':
        h.log(`${name(ev.player)} 請選擇要交換位置的玩家。`, 'info');
        break;
      case 'exchange':
        h.log(`${name(ev.player)} 與 ${name(ev.target)} 交換位置！`);
        await w.swap(ev.player, ev.target, ev.pos_a, ev.pos_b);
        live.players[ev.player].position = ev.pos_a;
        live.players[ev.target].position = ev.pos_b;
        break;
      case 'custom_grant':
        live.players[ev.player].custom_move = true;
        w.floatText('取得自選移動權', pawnPos(ev.player), { bg: 'rgba(91,33,182,.92)' });
        h.log(`${name(ev.player)} 取得自選移動權！下一個可移動的回合可選擇骰子。`, 'info');
        refresh();
        await this.sleep(0.6);
        break;
      case 'carbon_tax': {
        h.log(`觸發碳稅事件！擁有火力電廠的玩家支付 ${ev.amount} 電力。`, 'tax');
        if (ev.owner != null) {
          const tile = live.plants.find((x) => x.name === '火力').tile;
          closeup(tile);
          w.ripple(w.tilePos(tile), '#a16207');
          w.setHighlight('火力', true);
          await this.sleep(0.6);
        } else {
          h.log('目前沒有玩家擁有火力電廠，不需支付碳稅。');
          await this.sleep(0.4);
        }
        break;
      }
      case 'pay_failed':
        w.floatText('電力不足，無法支付', pawnPos(ev.player), { bg: 'rgba(127,29,29,.95)' });
        h.log(`${name(ev.player)} 電力 ${ev.power} 不足 ${ev.amount}，不扣電力。`, 'warn');
        await this.sleep(0.6);
        break;
      case 'skip_set':
        live.players[ev.player].skip_turn = true;
        h.log(`${name(ev.player)} 下一回合不能移動（${ev.reason}）。`, 'warn');
        refresh();
        break;
      case 'donation':
        h.log(`捐贈事件！電力最低的兩位其他玩家（${ev.recipients.map(name).join('、')}）各獲得 ${ev.amount} 電力。`, 'info');
        await this.sleep(0.25);
        break;
      case 'disaster': {
        const quake = ev.kind === 'earthquake';
        h.log(quake ? '發生地震！核能及火力電廠失去所有權。' : '發生颱風！風力及太陽能電廠失去所有權。', 'loss');
        const tiles = ev.plants.map((n) => live.plants.find((x) => x.name === n).tile);
        if (this.auto && !w.fast) await w.focusTiles(tiles, 0.65);
        if (quake) w.shake(0.14, 0.8);
        tiles.forEach((t, i) => {
          const p = w.tilePos(t);
          w.floatText(quake ? '地震 −重置' : '颱風 −重置', p, { bg: 'rgba(127,29,29,.95)', size: 34 });
          w.ripple(p, quake ? '#f59e0b' : '#7dd3fc', i * 0.2);
          w.ripple(p, quake ? '#f59e0b' : '#7dd3fc', i * 0.2 + 0.25);
        });
        ev.plants.forEach((n) => w.jiggle(n, 0.9, quake ? 0.1 : 0.16));
        await this.sleep(1.0);
        if (this.auto && !w.fast) await w.backToBase(0.55);
        break;
      }
      case 'jail':
        h.log(`${name(ev.player)} 入獄！被送往監獄。`, 'loss');
        await w.moveTo(ev.player, ev.to, 0.7, 1.4);
        live.players[ev.player].position = ev.to;
        break;
      case 'parking':
        w.floatText('停車場：下回合停一次', pawnPos(ev.player), { bg: 'rgba(100,116,139,.92)' });
        h.log(`${name(ev.player)} 停在停車場，下回合不能移動。`, 'warn');
        await this.sleep(0.5);
        break;
      case 'turn_end':
        [...w.highlight].forEach((n) => w.setHighlight(n, false));
        w.hideDice();
        w.setActive(null);
        if (w.mode === 'close' && !w.fast) await w.backToBase(0.4);
        break;
      case 'round_end':
        h.log(`第 ${ev.round} 回合結束。`);
        break;
      case 'game_over': {
        h.log(`遊戲結束！${ev.winners.length === 1 ? `恭喜 ${ev.winners[0]} 獲勝！` : `平手，共同獲勝：${ev.winners.join('、')}`}`, 'turn');
        if (!w.fast) await w.setView('iso', 0.6);
        w.confetti(live.players.filter((p) => ev.winners.includes(p.name)).map((p) => p.color));
        await this.sleep(1.4); // 先讓玩家看到最終棋面
        h.showRanking(ev.scores, ev.winners, live.players);
        break;
      }
      default:
        break;
    }
  }
}
