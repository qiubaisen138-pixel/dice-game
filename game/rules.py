"""發電廠 規則核心。

由 power_monopoly_improved.py 抽出：所有 input()/print() 改成「決策階段」與「事件清單」，
讓 Flask 成為唯一的權威狀態來源，前端只負責呈現事件。

對應規則核心名稱：
    build_plant   -> PowerGame._act_buy
    collect_power -> PowerGame._gain_plant_power
    apply_weather -> PowerGame._handle_weather
    resolve_disaster -> PowerGame._handle_disaster
"""
import random
import uuid
from dataclasses import dataclass, field
from typing import Optional

BOARD_SIZE = 44
TOTAL_ROUNDS = 30
MIN_PLAYERS, MAX_PLAYERS = 2, 5
CARBON_TAX = 50
DONATION = 20
START_POWER = 100  # 所有玩家開局電力（固定值）

# 八種電廠：價格與收益集中設定（名稱: (建置費, 收益)）
PLANT_DATA = {
    "核能": (120, 100),
    "火力": (110, 90),
    "水力": (100, 80),
    "太陽能": (90, 70),
    "風力": (80, 60),
    "地熱": (70, 50),
    "生質能": (60, 40),
    "洋流": (50, 30),
}

# 棋盤：索引 0 起，順時針。角落：0 起點、11 監獄、22 停車場、33 入獄。
BOARD_DATA = [
    ("起點", "start", 0), ("背風", "weather", 0), ("電力 -20", "normal", -20),
    ("水力", "plant", 0), ("電力 +10", "normal", 10), ("晴天", "weather", 0),
    ("電力 +10", "normal", 10), ("電力 -10", "normal", -10), ("風力", "plant", 0),
    ("電力 +20", "normal", 20), ("電力 +10", "normal", 10),
    # 11 ~ 21
    ("監獄", "prison", 0), ("電力 +10", "normal", 10), ("交換", "event", 0),
    ("電力 +10", "normal", 10), ("生質能", "plant", 0), ("電力 +10", "normal", 10),
    ("電力 -10", "normal", -10), ("核能", "plant", 0), ("電力 +20", "normal", 20),
    ("電力 -10", "normal", -10),  # 第 20 格：原資料缺一格，暫補（待組員確認）
    ("自選", "event", 0),
    # 22 ~ 32
    ("停車場", "parking", 0), ("電力 -20", "normal", -20), ("碳稅", "event", 0),
    ("電力 -10", "normal", -10), ("太陽能", "plant", 0), ("電力 +20", "normal", 20),
    ("季風", "weather", 0), ("地熱", "plant", 0), ("電力 -20", "normal", -20),
    ("捐贈", "event", 0), ("電力 -10", "normal", -10),
    # 33 ~ 43
    ("入獄", "jail", 0), ("地震", "event", 0), ("電力 -10", "normal", -10),
    ("洋流", "plant", 0), ("電力 -10", "normal", -10), ("颱風", "event", 0),
    ("電力 +10", "normal", 10), ("陰天", "weather", 0), ("火力", "plant", 0),
    ("電力 +10", "normal", 10), ("電力 -10", "normal", -10),
]
assert len(BOARD_DATA) == BOARD_SIZE, "棋盤格數必須為 44"

DISASTERS = {"地震": ("earthquake", ["核能", "火力"]), "颱風": ("typhoon", ["風力", "太陽能"])}

WEATHER_TEXT = {
    "晴天": "下次太陽能發電收入加倍",
    "陰天": "下次太陽能發電收入為 0",
    "背風": "下次風力發電收入為 0",
    "季風": "下次風力或洋流其中一種發電收入加倍",
}

# 玩家外觀：顏色 + 形狀符號（同時以色相與形狀區分）
PLAYER_STYLE = [
    {"color": "#e5484d", "symbol": "●", "shape": "sphere"},
    {"color": "#3b82f6", "symbol": "■", "shape": "cube"},
    {"color": "#22c55e", "symbol": "▲", "shape": "cone"},
    {"color": "#f59e0b", "symbol": "◆", "shape": "octa"},
    {"color": "#a855f7", "symbol": "⬟", "shape": "dodeca"},
]

RULES_NOTES = [
    "規則來源：power_monopoly_improved.py（第二週程式）。尚未能對照期中報告 PDF 與學習單，差異見 README「規則差異」。",
    "起始電力：依使用者指定，所有玩家開局固定為 100（原程式為 0）。",
    "棋盤：原資料只有 43 格，已在第 20 格補上「電力 -10」使四角落對齊 44 格（待組員確認）。",
    "買不起電廠：不罰停（與 improved 版一致）；伺服器保留 buy_fail_skips_turn 參數可還原較早版本行為，但目前畫面未提供此選項。",
    "回合：全部玩家各行動一次為一回合，共 30 回合；經過起點不給電力。",
    "發電：經過自己電廠與停留都會收益；天氣為全體玩家共用，由任何玩家下一次符合的收益消耗一次，同類新天氣覆蓋舊效果（與原程式「天氣屬於玩家」不同）。",
    "同分：順序擲骰同分、捐贈最低者同分，均依入座順序（穩定排序）；最高電力同分者共同獲勝。",
    "捐贈：原程式為「電力最低兩位其他玩家各 +20」，擲到的人不需支付；依 V1.0 規格，捐贈後觸發者電力低於 40 則下一回合不能移動。",
    "碳稅：火力電廠持有人支付 50；電力不足時不扣並停一回合；依 V1.0 規格，支付後剩餘電力低於 50 也停一回合。",
]


class RuleError(Exception):
    """被拒絕的動作；code 供前端判斷，message 為給玩家的原因。"""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class Player:
    id: int
    name: str
    power: int = 0
    position: int = 0
    skip_turn: bool = False
    custom_move: bool = False
    effects: dict = field(default_factory=dict)  # 已停用：天氣改由 PowerGame.weather_effects 全域管理


@dataclass
class Plant:
    name: str
    price: int
    income: int
    owner: Optional[int] = None


class PowerGame:
    def __init__(self, names, start_power=START_POWER, buy_fail_skips_turn=False,
                 seed=None, allow_test_dice=False):
        names = [str(n).strip() for n in names]
        if not MIN_PLAYERS <= len(names) <= MAX_PLAYERS:
            raise RuleError("bad_players", "玩家人數必須介於 2～5 人。")
        names = [n or f"玩家{i + 1}" for i, n in enumerate(names)]
        if any(len(n) > 12 for n in names):
            raise RuleError("bad_players", "玩家名稱最多 12 個字。")
        if len(set(names)) != len(names):
            raise RuleError("dup_name", "玩家名稱不可重複。")
        if isinstance(start_power, bool) or start_power != START_POWER:
            raise RuleError("bad_config", f"起始電力固定為 {START_POWER}。")

        self.id = uuid.uuid4().hex[:8]
        self.seed = seed if seed is not None else random.randrange(1 << 30)
        self.rng = random.Random(self.seed)
        self.allow_test_dice = allow_test_dice
        self.config = {"start_power": start_power,
                       "buy_fail_skips_turn": bool(buy_fail_skips_turn)}
        self.board = [{"index": i, "name": n, "type": t, "value": v}
                      for i, (n, t, v) in enumerate(BOARD_DATA)]
        self.plants = {n: Plant(n, p, inc) for n, (p, inc) in PLANT_DATA.items()}
        self.plant_tile = {t["name"]: t["index"] for t in self.board if t["type"] == "plant"}
        self.players = [Player(i, n, power=start_power) for i, n in enumerate(names)]
        # 全體玩家共用的待生效天氣；依電廠類型保存，最新效果覆蓋同類舊效果。
        self.weather_effects = {}

        self.version = 0
        self.round = 1
        self.current = 0
        self.phase = "roll"
        self.pending = {}
        self.last_dice = None
        self.winners = []
        self.scores = []
        self.ledger = []
        self.events = []
        self.opening_events = []
        self._determine_order()
        self.events = []
        self._begin_turn()
        self.opening_events = self.opening_events + self.events

    # ------------------------------------------------------------------ 工具
    def _emit(self, type_, **kw):
        self.events.append({"type": type_, **kw})

    def _roll(self):
        return self.rng.randint(1, 6), self.rng.randint(1, 6)

    def _cur(self):
        return self.players[self.current]

    def _prison_index(self):
        return next(t["index"] for t in self.board if t["type"] == "prison")

    def _owned(self, pid):
        return [n for n, p in self.plants.items() if p.owner == pid]

    # ------------------------------------------------------------- 開局順序
    def _determine_order(self):
        results = []
        for p in self.players:
            d1, d2 = self._roll()
            results.append((d1 + d2, p, (d1, d2)))
            self._emit("order_roll", name=p.name, dice=[d1, d2], total=d1 + d2)
        results.sort(key=lambda r: r[0], reverse=True)  # 穩定排序：同分依輸入順序
        self.players = [r[1] for r in results]
        for i, p in enumerate(self.players):
            p.id = i
        self._emit("order_result", order=[p.name for p in self.players])
        self.opening_events = list(self.events)

    # -------------------------------------------------------- 電力與帳目
    def _change_power(self, p, amount, reason):
        before = p.power
        p.power = max(0, p.power + amount)
        self._emit("power", player=p.id, before=before, after=p.power,
                   requested=amount, reason=reason)
        self.ledger.append({"round": self.round, "player": p.id, "name": p.name,
                            "delta": p.power - before, "requested": amount,
                            "reason": reason, "after": p.power})
        del self.ledger[:-40]

    def _set_skip(self, p, reason):
        p.skip_turn = True
        self._emit("skip_set", player=p.id, reason=reason)

    def _pay_power(self, p, amount, reason):
        if p.power >= amount:
            self._change_power(p, -amount, reason)
            return True
        self._emit("pay_failed", player=p.id, amount=amount, power=p.power)
        self._set_skip(p, f"無法支付{reason}")
        return False

    # ------------------------------------------------------- 回合流程
    def _begin_turn(self):
        """開始目前玩家的回合；被設定跳過者直接結束回合，直到輪到可行動者。"""
        while self.phase != "over":
            p = self._cur()
            self._emit("turn_start", player=p.id, round=self.round)
            if p.skip_turn:
                p.skip_turn = False
                self._emit("skip_turn", player=p.id)
                self._end_turn(begin_next=False)
                continue
            self.phase, self.pending = "roll", {}
            return

    def _end_turn(self, begin_next=True):
        p = self._cur()
        self._emit("turn_end", player=p.id)
        self.current += 1
        if self.current >= len(self.players):
            self._emit("round_end", round=self.round)
            self.round += 1
            self.current = 0
            if self.round > TOTAL_ROUNDS:
                self._finish()
                return
        self.phase, self.pending = "roll", {}
        if begin_next:
            self._begin_turn()

    def _finish(self):
        self.phase, self.pending = "over", {}
        scores = [{"id": p.id, "name": p.name, "power": p.power} for p in self.players]
        highest = max(s["power"] for s in scores)
        self.winners = [s["name"] for s in scores if s["power"] == highest]
        self.scores = sorted(scores, key=lambda s: -s["power"])
        self._emit("game_over", winners=self.winners, scores=self.scores)

    # ------------------------------------------------------- 對外：套用動作
    def legal_actions(self):
        p = self._cur()
        if self.phase == "roll":
            return [{"type": "roll", "label": "擲骰子"}]
        if self.phase == "choose_move":
            d1, d2 = self.pending["dice"]
            return [
                {"type": "choose_move", "choice": 1, "label": f"第一顆骰子（{d1} 步）"},
                {"type": "choose_move", "choice": 2, "label": f"第二顆骰子（{d2} 步）"},
                {"type": "choose_move", "choice": 3, "label": f"兩顆總和（{d1 + d2} 步）"},
            ]
        if self.phase == "buy":
            pl = self.plants[self.pending["plant"]]
            return [
                {"type": "buy", "buy": True, "label": f"購買{pl.name}電廠（-{pl.price}）"},
                {"type": "buy", "buy": False, "label": "不購買"},
            ]
        if self.phase == "exchange":
            return [{"type": "exchange", "target": o.id, "label": f"與 {o.name} 交換位置"}
                    for o in self.players if o.id != p.id]
        return []

    def apply(self, action):
        """驗證階段、行動者與參數後套用動作，回傳此動作產生的事件清單。"""
        if self.phase == "over":
            raise RuleError("game_over", "遊戲已結束，請重新開局。")
        kind = action.get("type")
        pid = action.get("player_id")
        if pid is not None:
            if isinstance(pid, bool) or not isinstance(pid, int) or pid != self.current:
                raise RuleError("not_your_turn", "還沒輪到這位玩家。")
        expected = {"roll": "roll", "choose_move": "choose_move",
                    "buy": "buy", "exchange": "exchange"}
        if kind not in expected:
            raise RuleError("bad_action", "未知的動作。")
        if self.phase != expected[kind]:
            raise RuleError("bad_phase", f"目前階段不能執行「{kind}」。")

        self.events = []
        p = self._cur()
        if kind == "roll":
            self._act_roll(p, action.get("dice"))
        elif kind == "choose_move":
            choice = action.get("choice")
            if isinstance(choice, bool) or not isinstance(choice, int) or choice not in (1, 2, 3):
                raise RuleError("bad_param", "請選擇 1、2 或 3。")
            self._act_choose_move(p, choice)
        elif kind == "buy":
            buy = action.get("buy")
            if not isinstance(buy, bool):
                raise RuleError("bad_param", "請選擇購買或不購買。")
            self._act_buy(p, buy)
        elif kind == "exchange":
            target = action.get("target")
            if (not isinstance(target, int) or isinstance(target, bool)
                    or not 0 <= target < len(self.players) or target == p.id):
                raise RuleError("bad_param", "請選擇另一位有效的玩家。")
            self._act_exchange(p, self.players[target])
        self.version += 1
        return self.events

    # ------------------------------------------------------- 擲骰與移動
    def _act_roll(self, p, test_dice):
        if test_dice is not None:
            if not self.allow_test_dice:
                raise RuleError("test_dice_disabled", "固定骰序僅限測試模式。")
            if (not isinstance(test_dice, (list, tuple)) or len(test_dice) != 2
                    or not all(isinstance(d, int) and not isinstance(d, bool) and 1 <= d <= 6
                               for d in test_dice)):
                raise RuleError("bad_param", "骰子必須是兩個 1～6 的整數。")
            d1, d2 = test_dice
        else:
            d1, d2 = self._roll()
        self.last_dice = [d1, d2]
        self._emit("dice", player=p.id, dice=[d1, d2])
        if p.custom_move:
            self.phase, self.pending = "choose_move", {"dice": [d1, d2]}
            self._emit("custom_prompt", player=p.id, dice=[d1, d2])
            return
        self._move_and_land(p, d1 + d2)

    def _act_choose_move(self, p, choice):
        d1, d2 = self.pending["dice"]
        steps = {1: d1, 2: d2, 3: d1 + d2}[choice]
        p.custom_move = False
        self._emit("custom_used", player=p.id, choice=choice, steps=steps)
        self._move_and_land(p, steps)

    def _move_and_land(self, p, steps):
        self.phase, self.pending = "moving", {}  # 暫時階段：結算期間不接受玩家動作
        old = p.position
        self._emit("move_plan", player=p.id, steps=steps, **{"from": old},
                   to=(old + steps) % BOARD_SIZE)
        for i in range(steps):
            p.position = (p.position + 1) % BOARD_SIZE
            self._emit("step", player=p.id, pos=p.position, n=i + 1, of=steps)
            if i != steps - 1:  # 途經：只有電廠格有收益；最後一格留給落點事件
                tile = self.board[p.position]
                if tile["type"] == "plant":
                    self._gain_plant_power(p, tile["name"], via="pass")
        if old + steps >= BOARD_SIZE:
            self._emit("passed_start", player=p.id)
        tile = self.board[p.position]
        self._emit("land", player=p.id, pos=p.position, tile=tile["name"], ttype=tile["type"])
        self._handle_tile(p, tile)
        if self.phase == "moving":  # 落點事件沒有要求玩家決策 -> 直接結束回合
            self._end_turn()

    # ------------------------------------------------------- 格子效果
    def _handle_tile(self, p, tile):
        t, name = tile["type"], tile["name"]
        if t == "normal":
            self._change_power(p, tile["value"], name)
        elif t == "plant":
            self._handle_plant_tile(p, name)
        elif t == "weather":
            self._handle_weather(p, name)
        elif t == "event":
            self._handle_event(p, name)
        elif t == "parking":
            self._emit("parking", player=p.id)
            self._set_skip(p, "停車場")
        elif t == "jail":
            self._handle_jail(p)
        # start / prison：無額外效果

    def _handle_plant_tile(self, p, name):
        plant = self.plants[name]
        if plant.owner is None:
            if p.power < plant.price:
                self._emit("buy_blocked", player=p.id, plant=name,
                           price=plant.price, power=p.power)
                if self.config["buy_fail_skips_turn"]:
                    self._set_skip(p, "買不起電廠")
                return
            self.phase, self.pending = "buy", {"plant": name}
            self._emit("buy_prompt", player=p.id, plant=name, price=plant.price)
        elif plant.owner == p.id:
            self._gain_plant_power(p, name, via="land")
        else:
            self._emit("plant_foreign", player=p.id, plant=name, owner=plant.owner)

    def _act_buy(self, p, buy):
        name = self.pending["plant"]
        plant = self.plants[name]
        if buy:
            self._change_power(p, -plant.price, f"購買{name}電廠")
            plant.owner = p.id
            self._emit("buy", player=p.id, plant=name, price=plant.price)
        else:
            self._emit("buy_declined", player=p.id, plant=name)
        self._end_turn()

    def _gain_plant_power(self, p, name, via):
        plant = self.plants[name]
        if plant.owner != p.id:
            return
        mult, weather = 1, None
        if name in ("太陽能", "風力"):
            eff = self.weather_effects.pop(name, None)
            if eff == "double":
                mult, weather = 2, "晴天" if name == "太陽能" else "季風"
            elif eff == "zero":
                mult, weather = 0, "陰天" if name == "太陽能" else "背風"
        if name in ("風力", "洋流") and mult == 1:
            # 季風是風力／洋流共用的一次性效果，由任何玩家先觸發符合電廠收益者消耗。
            if self.weather_effects.get("風力或洋流") == "double":
                self.weather_effects.pop("風力或洋流", None)
                mult, weather = 2, "季風"
        amount = plant.income * mult
        self._emit("income", player=p.id, plant=name, base=plant.income, mult=mult,
                   weather=weather, amount=amount, via=via,
                   formula=f"{plant.income} × {mult}" + (f"（{weather}）" if weather else ""))
        self._change_power(p, amount, f"{name}電廠發電")

    def _handle_weather(self, p, name):
        if name == "晴天":
            self.weather_effects["太陽能"] = "double"
            plants = ["太陽能"]
        elif name == "陰天":
            self.weather_effects["太陽能"] = "zero"
            plants = ["太陽能"]
        elif name == "背風":
            # 背風只影響風力；覆蓋先前季風在風力上的待生效效果。
            self.weather_effects.pop("風力或洋流", None)
            self.weather_effects["風力"] = "zero"
            plants = ["風力"]
        else:  # 季風：風力或洋流任一先發電者消耗一次
            self.weather_effects.pop("風力", None)
            self.weather_effects["風力或洋流"] = "double"
            plants = ["風力", "洋流"]
        self._emit("weather_set", player=p.id, weather=name, plants=plants,
                   text=f"{name}：{WEATHER_TEXT[name]}")

    def _handle_event(self, p, name):
        if name == "交換":
            self.phase, self.pending = "exchange", {"for": p.id}
            self._emit("exchange_prompt", player=p.id)
        elif name == "自選":
            p.custom_move = True
            self._emit("custom_grant", player=p.id)
        elif name == "碳稅":
            owner = self.plants["火力"].owner
            self._emit("carbon_tax", owner=owner, amount=CARBON_TAX)
            if owner is not None:
                tax_player = self.players[owner]
                paid = self._pay_power(tax_player, CARBON_TAX, "碳稅")
                # 規格要求：支付後剩餘電力低於 50，下一回合不得移動。
                if paid and tax_player.power < CARBON_TAX:
                    self._set_skip(tax_player, "碳稅後電力低於 50")
        elif name == "捐贈":
            others = sorted((o for o in self.players if o.id != p.id), key=lambda o: o.power)
            recipients = others[:2]
            self._emit("donation", player=p.id, recipients=[o.id for o in recipients],
                       amount=DONATION)
            for o in recipients:
                self._change_power(o, DONATION, "捐贈")
            # 捐贈不扣除觸發者電力；若執行後自身電力仍低於 40，跳過下一回合。
            if p.power < 40:
                self._set_skip(p, "捐贈後自身電力低於 40")
        elif name in DISASTERS:
            self._handle_disaster(name)

    def _handle_disaster(self, name):
        kind, names = DISASTERS[name]
        self._emit("disaster", kind=kind, plants=names)
        for pn in names:
            plant = self.plants[pn]
            if plant.owner is not None:
                owner = plant.owner
                plant.owner = None
                self._emit("plant_lost", player=owner, plant=pn, cause=name)

    def _handle_jail(self, p):
        p.position = self._prison_index()
        self._emit("jail", player=p.id, to=p.position)
        owned = self._owned(p.id)
        if owned:
            lost = self.rng.choice(owned)
            self.plants[lost].owner = None
            self._emit("plant_lost", player=p.id, plant=lost, cause="入獄")

    def _act_exchange(self, p, target):
        p.position, target.position = target.position, p.position
        self._emit("exchange", player=p.id, target=target.id,
                   pos_a=p.position, pos_b=target.position)
        self._end_turn()

    # ------------------------------------------------------- 狀態輸出
    def view(self):
        players = []
        for p in self.players:
            players.append({
                "id": p.id, "name": p.name, "power": p.power, "position": p.position,
                "skip_turn": p.skip_turn, "custom_move": p.custom_move,
                "effects": [],
                "plants": self._owned(p.id), **PLAYER_STYLE[p.id],
            })
        return {
            "game_id": self.id, "version": self.version, "seed": self.seed,
            "phase": self.phase, "round": min(self.round, TOTAL_ROUNDS),
            "total_rounds": TOTAL_ROUNDS, "current": self.current,
            "players": players,
            "weather_effects": [{"key": k, "value": v, "text": _effect_text(k, v)}
                                for k, v in self.weather_effects.items()],
            "plants": [{"name": n, "price": pl.price, "income": pl.income,
                        "owner": pl.owner, "tile": self.plant_tile[n]}
                       for n, pl in self.plants.items()],
            "board": self.board, "pending": self.pending,
            "legal_actions": self.legal_actions(), "last_dice": self.last_dice,
            "winners": self.winners, "scores": self.scores,
            "ledger": self.ledger[-12:], "config": self.config,
            "rules_notes": RULES_NOTES, "carbon_tax": CARBON_TAX,
            "test_mode": self.allow_test_dice,
        }


def _effect_text(key, value):
    return {
        ("太陽能", "double"): "下次太陽能收益 ×2（晴天）",
        ("太陽能", "zero"): "下次太陽能收益 ×0（陰天）",
        ("風力", "zero"): "下次風力收益 ×0（背風）",
        ("風力", "double"): "下次風力收益 ×2",
        ("風力或洋流", "double"): "下次風力或洋流收益 ×2（季風）",
    }.get((key, value), f"{key}:{value}")
