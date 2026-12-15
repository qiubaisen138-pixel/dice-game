"""執行：python -m unittest discover -s tests -v   （需在專案根目錄）"""
import os
import sys
import random
import unittest

os.environ["POWER_TEST"] = "1"
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from game.rules import BOARD_DATA, BOARD_SIZE, PowerGame, RuleError  # noqa: E402


def new_game(n=3, **kw):
    g = PowerGame([f"P{i}" for i in range(n)], seed=7, allow_test_dice=True, **kw)
    for p in g.players:
        p.power = 0
    return g


def idx(name):
    return next(i for i, t in enumerate(BOARD_DATA) if t[0] == name)


def put_before(g, tile_name, steps_dice):
    """讓目前玩家站在能用 steps_dice 剛好走到 tile_name 的位置。"""
    p = g._cur()
    p.position = (idx(tile_name) - sum(steps_dice)) % BOARD_SIZE
    return p


class BoardTests(unittest.TestCase):
    def test_board_has_44_tiles_and_corners(self):
        self.assertEqual(len(BOARD_DATA), 44)
        for i, t in ((0, "start"), (11, "prison"), (22, "parking"), (33, "jail")):
            self.assertEqual(BOARD_DATA[i][1], t)

    def test_eight_plants_on_board(self):
        names = [t[0] for t in BOARD_DATA if t[1] == "plant"]
        self.assertEqual(len(names), 8)
        self.assertEqual(len(set(names)), 8)


class RuleTests(unittest.TestCase):
    def test_start_state(self):
        g = new_game()
        self.assertEqual(g.round, 1)
        self.assertEqual(g.phase, "roll")
        self.assertTrue(all(p.position == 0 for p in g.players))

    def test_player_count_validation(self):
        with self.assertRaises(RuleError):
            PowerGame(["a"])
        with self.assertRaises(RuleError):
            PowerGame(["a", "a"])

    def test_buy_flow_and_insufficient_power(self):
        g = new_game()
        p = put_before(g, "水力", (1, 2))      # 水力 100
        p.power = 100
        g.apply({"type": "roll", "dice": [1, 2]})
        self.assertEqual(g.phase, "buy")
        g.apply({"type": "buy", "buy": True})
        self.assertEqual(g.plants["水力"].owner, p.id)
        self.assertEqual(p.power, 0)
        self.assertEqual(g.current, 1)          # 輪到下一位

        g = new_game()
        p = put_before(g, "水力", (1, 2))
        g.apply({"type": "roll", "dice": [1, 2]})   # 電力 0，買不起
        self.assertEqual(g.phase, "roll")
        self.assertFalse(p.skip_turn)               # 預設不罰停

        g = new_game(buy_fail_skips_turn=True)
        p = put_before(g, "水力", (1, 2))
        g.apply({"type": "roll", "dice": [1, 2]})
        self.assertTrue(p.skip_turn)

    def test_weather_double_consumed_once(self):
        g = new_game()
        g.plants["太陽能"].owner = 0
        p = g.players[0]
        g.current = 0
        g.weather_effects["太陽能"] = "double"
        p.position = idx("太陽能") - 3
        g.apply({"type": "roll", "dice": [1, 2]})
        self.assertEqual(p.power, 140)               # 70 × 2
        self.assertNotIn("太陽能", g.weather_effects)
        # 下一次沒有加倍
        g.current = 0
        g.phase = "roll"
        p.position = idx("太陽能") - 3
        g.apply({"type": "roll", "dice": [1, 2]})
        self.assertEqual(p.power, 210)

    def test_cloudy_zero_and_monsoon(self):
        g = new_game()
        g.plants["洋流"].owner = 0
        p = g.players[0]
        g.weather_effects["風力或洋流"] = "double"
        p.position = idx("洋流") - 2
        g.apply({"type": "roll", "dice": [1, 1]})
        self.assertEqual(p.power, 60)                # 30 × 2
        self.assertNotIn("風力或洋流", g.weather_effects)


    def test_weather_is_shared_between_players(self):
        g = new_game(2)
        g.plants["太陽能"].owner = 1
        g._handle_weather(g.players[0], "晴天")
        self.assertEqual(g.weather_effects.get("太陽能"), "double")
        g._gain_plant_power(g.players[1], "太陽能", "經過")
        self.assertEqual(g.players[1].power, 140)
        self.assertNotIn("太陽能", g.weather_effects)

    def test_new_weather_overwrites_same_plant_globally(self):
        g = new_game(2)
        g._handle_weather(g.players[0], "晴天")
        g._handle_weather(g.players[1], "陰天")
        self.assertEqual(g.weather_effects.get("太陽能"), "zero")
        g.plants["太陽能"].owner = 0
        g._gain_plant_power(g.players[0], "太陽能", "停留")
        self.assertEqual(g.players[0].power, 0)
        self.assertNotIn("太陽能", g.weather_effects)

    def test_monsoon_is_shared_and_consumed_by_first_matching_player(self):
        g = new_game(2)
        g.plants["洋流"].owner = 1
        g._handle_weather(g.players[0], "季風")
        g._gain_plant_power(g.players[1], "洋流", "經過")
        self.assertEqual(g.players[1].power, 60)
        self.assertNotIn("風力或洋流", g.weather_effects)

    def test_monsoon_doubles_wind_and_is_consumed(self):
        g = new_game(2)
        g.plants["風力"].owner = 0
        g._handle_weather(g.players[1], "季風")
        g._gain_plant_power(g.players[0], "風力", "停留")
        self.assertEqual(g.players[0].power, 120)    # 60 × 2
        self.assertNotIn("風力或洋流", g.weather_effects)

    def test_leeward_and_monsoon_override_each_other_on_wind(self):
        g = new_game(2)
        g._handle_weather(g.players[0], "季風")
        g._handle_weather(g.players[1], "背風")
        self.assertEqual(g.weather_effects, {"風力": "zero"})
        g._handle_weather(g.players[0], "季風")
        self.assertEqual(g.weather_effects, {"風力或洋流": "double"})

    def test_view_exposes_shared_weather(self):
        g = new_game(2)
        g._handle_weather(g.players[0], "晴天")
        v = g.view()
        self.assertEqual([e["key"] for e in v["weather_effects"]], ["太陽能"])
        self.assertTrue(all(p["effects"] == [] for p in v["players"]))

    def test_pass_through_plant_pays_income(self):
        g = new_game()
        g.plants["風力"].owner = 0
        p = g.players[0]
        p.position = idx("風力") - 2
        g.apply({"type": "roll", "dice": [2, 2]})    # 走 4 步，途經風力
        self.assertEqual(p.power, 60 + 10)           # 途經風力 +60，落點「電力 +10」

    def test_earthquake_resets_only_nuclear_and_thermal(self):
        g = new_game()
        for n in ("核能", "火力", "水力"):
            g.plants[n].owner = 1
        p = put_before(g, "地震", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertIsNone(g.plants["核能"].owner)
        self.assertIsNone(g.plants["火力"].owner)
        self.assertEqual(g.plants["水力"].owner, 1)

    def test_typhoon_resets_wind_and_solar(self):
        g = new_game()
        for n in ("風力", "太陽能", "地熱"):
            g.plants[n].owner = 2
        put_before(g, "颱風", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertIsNone(g.plants["風力"].owner)
        self.assertIsNone(g.plants["太陽能"].owner)
        self.assertEqual(g.plants["地熱"].owner, 2)

    def test_custom_move_used_once(self):
        g = new_game()
        p = g.players[0]
        p.custom_move = True
        p.position = 0
        g.apply({"type": "roll", "dice": [2, 5]})
        self.assertEqual(g.phase, "choose_move")
        g.apply({"type": "choose_move", "choice": 2})
        self.assertFalse(p.custom_move)
        self.assertEqual(p.position, 5)
        # 下一次不再詢問
        g.current = 0
        g.phase = "roll"
        g.apply({"type": "roll", "dice": [1, 1]})
        self.assertNotEqual(g.phase, "choose_move")

    def test_carbon_tax_insufficient_sets_skip_without_deduct(self):
        g = new_game()
        g.plants["火力"].owner = 2          # 擁有者不是下一位，避免 skip 立刻被消耗
        g.players[2].power = 30
        put_before(g, "碳稅", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertEqual(g.players[2].power, 30)   # 不足時不扣電力
        self.assertTrue(g.players[2].skip_turn)    # 並設定下回合不能移動

    def test_carbon_tax_pays_50(self):
        g = new_game()
        g.plants["火力"].owner = 2
        g.players[2].power = 120
        put_before(g, "碳稅", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertEqual(g.players[2].power, 70)
        self.assertFalse(g.players[2].skip_turn)

    def test_carbon_tax_post_payment_below_50_sets_skip(self):
        g = new_game()
        g.plants["火力"].owner = 2
        g.players[2].power = 80
        put_before(g, "碳稅", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertEqual(g.players[2].power, 30)
        self.assertTrue(g.players[2].skip_turn)

    def test_donation_triggerer_below_40_sets_skip(self):
        g = new_game()
        p = put_before(g, "捐贈", (3, 4))
        p.power = 20
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertTrue(p.skip_turn)

    def test_donation_goes_to_two_lowest_others(self):
        g = new_game(4)
        for i, v in enumerate((50, 10, 30, 20)):
            g.players[i].power = v
        put_before(g, "捐贈", (3, 4))
        before = g.players[0].power
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertEqual(g.players[1].power, 30)   # 10 + 20
        self.assertEqual(g.players[3].power, 40)   # 20 + 20
        self.assertEqual(g.players[2].power, 30)   # 未受贈
        self.assertEqual(g.players[0].power, before)

    def test_parking_skips_next_turn(self):
        g = new_game(2)
        p = put_before(g, "停車場", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertTrue(p.skip_turn)
        g.apply({"type": "roll", "dice": [1, 1]})   # 玩家 2 行動，結束後 P1 被跳過
        self.assertEqual(g.current, 1)              # 跳過後又輪到玩家 2
        self.assertFalse(p.skip_turn)

    def test_jail_moves_to_prison_and_loses_one_plant(self):
        g = new_game()
        g.plants["核能"].owner = 0
        g.plants["水力"].owner = 0
        p = put_before(g, "入獄", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertEqual(p.position, 11)
        self.assertEqual(len([1 for pl in g.plants.values() if pl.owner == 0]), 1)

    def test_exchange_swaps_positions(self):
        g = new_game()
        g.players[1].position = 20
        p = put_before(g, "交換", (3, 4))
        g.apply({"type": "roll", "dice": [3, 4]})
        self.assertEqual(g.phase, "exchange")
        g.apply({"type": "exchange", "target": 1})
        self.assertEqual(p.position, 20)
        self.assertEqual(g.players[1].position, idx("交換"))

    def test_rejections(self):
        g = new_game()
        with self.assertRaises(RuleError):
            g.apply({"type": "buy", "buy": True})        # 階段不符
        with self.assertRaises(RuleError):
            g.apply({"type": "roll", "player_id": 1})    # 不是行動者
        with self.assertRaises(RuleError):
            g.apply({"type": "roll", "dice": [0, 9]})    # 骰子不合法

    def test_game_over_after_30_rounds_and_ties(self):
        g = new_game(2)
        for _ in range(60):
            g.apply({"type": "roll", "dice": [6, 6]})
            while g.phase in ("buy", "exchange", "choose_move"):
                g.apply({"type": "buy", "buy": False} if g.phase == "buy" else
                        {"type": "exchange", "target": 1 - g.current} if g.phase == "exchange" else
                        {"type": "choose_move", "choice": 3})
            if g.phase == "over":
                break
        self.assertEqual(g.phase, "over")
        self.assertEqual(g.view()["round"], 30)
        self.assertTrue(g.winners)
        with self.assertRaises(RuleError):
            g.apply({"type": "roll"})

    def test_randomized_games_finish_cleanly(self):
        # 多組隨機事件流程：確認所有決策階段都能持續推進到第 30 回合結算。
        for seed in range(20):
            game = PowerGame([f"P{i}" for i in range(5)], seed=seed)
            chooser = random.Random(seed + 1000)
            actions = 0
            while game.phase != "over" and actions < 500:
                legal = game.legal_actions()
                self.assertTrue(legal, (seed, game.phase, game.round, game.current))
                game.apply(chooser.choice(legal))
                actions += 1
            self.assertEqual(game.phase, "over", seed)
            self.assertEqual(game.view()["round"], 30, seed)

    def test_default_starting_power_is_100_for_every_player(self):
        g = PowerGame(["a", "b", "c"], seed=1)
        self.assertTrue(all(p.power == 100 for p in g.players))
        self.assertEqual(g.config["start_power"], 100)

    def test_other_starting_power_is_rejected(self):
        for bad in (0, 50, True, "100"):
            with self.assertRaises(RuleError):
                PowerGame(["a", "b"], start_power=bad)

    def test_player_name_length_limit(self):
        with self.assertRaises(RuleError):
            PowerGame(["a" * 13, "b"])

    def test_fixed_seed_is_reproducible(self):
        a = PowerGame(["a", "b", "c"], seed=42)
        b = PowerGame(["a", "b", "c"], seed=42)
        self.assertEqual([p.name for p in a.players], [p.name for p in b.players])


class ApiTests(unittest.TestCase):
    def setUp(self):
        import app as app_module
        self.client = app_module.app.test_client()
        r = self.client.post("/api/new", json={"players": ["甲", "乙"]}).get_json()
        self.gid, self.state = r["game_id"], r["state"]

    def post(self, body):
        return self.client.post(f"/api/action/{self.gid}", json=body)

    def test_stale_and_duplicate(self):
        ok = self.post({"type": "roll", "action_id": "a1", "expected_version": 0, "dice": [1, 2]})
        self.assertEqual(ok.status_code, 200)
        dup = self.post({"type": "roll", "action_id": "a1", "expected_version": 0, "dice": [1, 2]})
        self.assertTrue(dup.get_json().get("duplicate"))
        stale = self.post({"type": "roll", "action_id": "a2", "expected_version": 0})
        self.assertEqual(stale.status_code, 409)
        self.assertIn("state", stale.get_json())

    def test_validation_errors_return_state(self):
        r = self.post({"type": "buy", "buy": True, "action_id": "b1", "expected_version": 0})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.get_json()["error"]["code"], "bad_phase")
        self.assertIn("state", r.get_json())

    def test_state_endpoint_and_unknown_game(self):
        ok = self.client.get(f"/api/state/{self.gid}")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.get_json()["state"]["version"], 0)
        self.assertEqual(self.client.get("/api/state/nope").status_code, 404)

    def test_new_game_rejects_bad_start_power(self):
        r = self.client.post("/api/new", json={"players": ["甲", "乙"], "start_power": 0})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.get_json()["error"]["code"], "bad_config")

    def test_restart_resets_state(self):
        self.post({"type": "roll", "action_id": "c1", "expected_version": 0})
        r = self.client.post(f"/api/restart/{self.gid}").get_json()
        self.assertEqual(r["state"]["round"], 1)
        self.assertEqual(r["state"]["version"], 0)
        self.assertEqual(sorted(p["name"] for p in r["state"]["players"]), ["乙", "甲"])


if __name__ == "__main__":
    unittest.main()
