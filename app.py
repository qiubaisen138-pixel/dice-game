"""電力大富翁 3D：Flask 權威伺服器。

API
    POST /api/new            開局        {players:[...], start_power, buy_fail_skips_turn, seed?}
    GET  /api/state/<id>     取得狀態
    POST /api/action/<id>    提交動作    {type, ..., action_id, expected_version, player_id}
    POST /api/restart/<id>   以相同玩家與配置重新開局

重複送出（相同 action_id）會回傳同一份結果；過時操作（expected_version 不符）回 409 並附上權威狀態。
"""
import os
import threading
from collections import OrderedDict

from flask import Flask, jsonify, request, send_from_directory

from game.rules import PowerGame, RuleError

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=os.path.join(BASE_DIR, "static"), static_url_path="/static")

# 測試模式（固定骰序）只有設定環境變數 POWER_TEST=1 才會開啟；正式遊玩維持隨機。
TEST_MODE = os.environ.get("POWER_TEST") == "1"

_games = {}          # game_id -> {"game": PowerGame, "seen": OrderedDict(action_id -> response)}
_lock = threading.Lock()
MAX_GAMES = 50


def _error(code, message, status=400, game=None):
    body = {"ok": False, "error": {"code": code, "message": message}}
    if game is not None:
        body["state"] = game.view()  # 錯誤後以權威狀態恢復
    return jsonify(body), status


def _store(game):
    _games[game.id] = {"game": game, "seen": OrderedDict()}
    while len(_games) > MAX_GAMES:
        _games.pop(next(iter(_games)))


def _new_game(data):
    if not isinstance(data, dict):
        raise RuleError("bad_request", "請以 JSON 物件提供開局資料。")
    names = data.get("players")
    if not isinstance(names, list):
        raise RuleError("bad_players", "請提供玩家名稱清單。")
    seed = data.get("seed") if TEST_MODE else None
    if seed is not None and not isinstance(seed, int):
        raise RuleError("bad_param", "seed 必須是整數。")
    buy_fail = data.get("buy_fail_skips_turn", False)
    if not isinstance(buy_fail, bool):
        raise RuleError("bad_config", "買不起電廠是否停回合必須是布林值。")
    return PowerGame(
        names,
        start_power=data.get("start_power", 0),
        buy_fail_skips_turn=buy_fail,
        seed=seed,
        allow_test_dice=TEST_MODE,
    )


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.post("/api/new")
def api_new():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _error("bad_request", "請以 JSON 物件提供開局資料。", 400)
    try:
        game = _new_game(data)
    except RuleError as e:
        return _error(e.code, e.message)
    with _lock:
        _store(game)
    return jsonify({"ok": True, "game_id": game.id, "state": game.view(),
                    "events": game.opening_events})


@app.get("/api/state/<game_id>")
def api_state(game_id):
    with _lock:
        entry = _games.get(game_id)
        if not entry:
            return _error("no_game", "找不到這局遊戲，請重新開局。", 404)
        state = entry["game"].view()
    return jsonify({"ok": True, "game_id": game_id, "state": state, "events": []})


@app.post("/api/action/<game_id>")
def api_action(game_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _error("bad_request", "請以 JSON 物件提交動作。", 400)
    with _lock:
        entry = _games.get(game_id)
        if not entry:
            return _error("no_game", "找不到這局遊戲，請重新開局。", 404)
        game, seen = entry["game"], entry["seen"]

        action_id = data.get("action_id")
        if not isinstance(action_id, str) or not action_id:
            return _error("no_action_id", "缺少 action_id。", 400, game)
        if action_id in seen:  # 重送：回傳原結果，不再執行
            return jsonify({**seen[action_id], "duplicate": True})

        expected_version = data.get("expected_version")
        if (isinstance(expected_version, bool) or not isinstance(expected_version, int)
                or expected_version != game.version):
            return _error("stale", "畫面狀態已過時，已為你同步最新狀態。", 409, game)

        try:
            events = game.apply(data)
        except RuleError as e:
            return _error(e.code, e.message, 400, game)

        resp = {"ok": True, "game_id": game_id, "state": game.view(), "events": events}
        seen[action_id] = resp
        while len(seen) > 200:
            seen.popitem(last=False)
        return jsonify(resp)


@app.post("/api/restart/<game_id>")
def api_restart(game_id):
    with _lock:
        entry = _games.get(game_id)
        if not entry:
            return _error("no_game", "找不到這局遊戲，請重新開局。", 404)
        old = entry["game"]
        names = [p.name for p in sorted(old.players, key=lambda p: p.id)]
        try:
            game = _new_game({"players": names, **old.config})
        except RuleError as e:
            return _error(e.code, e.message)
        _store(game)
    return jsonify({"ok": True, "game_id": game.id, "state": game.view(),
                    "events": game.opening_events})


if TEST_MODE:
    @app.post("/api/_test/patch/<game_id>")
    def api_test_patch(game_id):
        """僅 POWER_TEST=1 時存在：把局面調到指定情境，供驗收截圖與邊界測試使用。"""
        with _lock:
            entry = _games.get(game_id)
        if not entry:
            return _error("no_game", "找不到這局遊戲。", 404)
        g, d = entry["game"], request.get_json(silent=True) or {}
        for p in d.get("players", []):
            pl = g.players[p["id"]]
            for k in ("position", "power", "skip_turn", "custom_move"):
                if k in p:
                    setattr(pl, k, p[k])
        if "weather_effects" in d:
            g.weather_effects = dict(d["weather_effects"])
        for name, owner in d.get("plants", {}).items():
            g.plants[name].owner = owner
        for k in ("round", "current"):
            if k in d:
                setattr(g, k, d[k])
        g.phase, g.pending = "roll", {}
        g.version += 1
        return jsonify({"ok": True, "state": g.view()})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"電力大富翁 3D 已啟動：http://127.0.0.1:{port}" + ("（測試模式）" if TEST_MODE else ""))
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
