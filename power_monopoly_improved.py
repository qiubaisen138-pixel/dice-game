import random
import tkinter
import turtle
from dataclasses import dataclass, field
from typing import Optional

# ==================================================
# 零、全域設定
# ==================================================

BOARD_SIZE = 44          # 棋盤總格數
TILE_SIZE = 48           # 每格邊長（像素）
START_X = -300           # 棋盤左下角 x
START_Y = -270           # 棋盤左下角 y

# 若不是 Windows，可改成 "PingFang TC"（macOS）或 "Noto Sans CJK TC"（Linux）
FONT_NAME = "Microsoft JhengHei"

PLAYER_COLORS = ["red", "blue", "green", "orange", "purple"]


# ==================================================
# 一、資料類別
# ==================================================

@dataclass
class PowerPlant:
    name: str
    price: int
    income: int
    owner: Optional[int] = None


@dataclass
class Player:
    name: str
    power: int = 0
    position: int = 0
    skip_turn: bool = False
    custom_move: bool = False
    weather_effects: dict = field(default_factory=dict)


@dataclass
class Tile:
    name: str
    tile_type: str
    value: int = 0


@dataclass
class Game:
    players: list[Player]
    board: list[Tile]
    plants: dict[str, PowerPlant]
    round: int = 1
    total_rounds: int = 30


# ==================================================
# 二、建立玩家、電廠與棋盤
# ==================================================

def create_players():
    """建立 2 至 5 位玩家，玩家名稱不可重複。"""
    while True:
        try:
            count = int(input("請輸入玩家人數（2～5人）："))
            if 2 <= count <= 5:
                break
            print("玩家人數必須介於 2～5 人。")
        except ValueError:
            print("請輸入數字。")

    players = []
    used_names = set()

    for i in range(count):
        while True:
            name = input(f"請輸入第 {i + 1} 位玩家名稱：").strip()

            if not name:
                name = f"玩家{i + 1}"

            if name in used_names:
                print(f"名稱「{name}」已被使用，請重新輸入。")
                continue

            break

        used_names.add(name)
        players.append(Player(name=name))

    return players


def create_power_plants():
    """建立八種電廠，設定購買價格與發電收入。"""
    data = {
        "核能": (120, 100),
        "火力": (110, 90),
        "水力": (100, 80),
        "太陽能": (90, 70),
        "風力": (80, 60),
        "地熱": (70, 50),
        "生質能": (60, 40),
        "洋流": (50, 30)
    }

    plants = {}

    for name, (price, income) in data.items():
        plants[name] = PowerPlant(name, price, income)

    return plants


def create_board():
    """建立 44 格棋盤，索引由 0 開始，順時針排列。
    四個角落：0 起點、11 監獄、22 停車場、33 入獄。"""
    board_data = [
        # 0 ~ 10
        ("起點", "start", 0),
        ("背風", "weather", 0),
        ("電力 -20", "normal", -20),
        ("水力", "plant", 0),
        ("電力 +10", "normal", 10),
        ("晴天", "weather", 0),
        ("電力 +10", "normal", 10),
        ("電力 -10", "normal", -10),
        ("風力", "plant", 0),
        ("電力 +20", "normal", 20),
        ("電力 +10", "normal", 10),

        # 11 ~ 21
        ("監獄", "prison", 0),
        ("電力 +10", "normal", 10),
        ("交換", "event", 0),
        ("電力 +10", "normal", 10),
        ("生質能", "plant", 0),
        ("電力 +10", "normal", 10),
        ("電力 -10", "normal", -10),
        ("核能", "plant", 0),
        ("電力 +20", "normal", 20),
        ("電力 -10", "normal", -10),   # 【補上的格子】原本這一段只有 10 格
        ("自選", "event", 0),

        # 22 ~ 32
        ("停車場", "parking", 0),
        ("電力 -20", "normal", -20),
        ("碳稅", "event", 0),
        ("電力 -10", "normal", -10),
        ("太陽能", "plant", 0),
        ("電力 +20", "normal", 20),
        ("季風", "weather", 0),
        ("地熱", "plant", 0),
        ("電力 -20", "normal", -20),
        ("捐贈", "event", 0),
        ("電力 -10", "normal", -10),

        # 33 ~ 43
        ("入獄", "jail", 0),
        ("地震", "event", 0),
        ("電力 -10", "normal", -10),
        ("洋流", "plant", 0),
        ("電力 -10", "normal", -10),
        ("颱風", "event", 0),
        ("電力 +10", "normal", 10),
        ("陰天", "weather", 0),
        ("火力", "plant", 0),
        ("電力 +10", "normal", 10),
        ("電力 -10", "normal", -10)
    ]

    board = [
        Tile(name, tile_type, value)
        for name, tile_type, value in board_data
    ]

    # 防呆：棋盤格數必須與 BOARD_SIZE 一致
    if len(board) != BOARD_SIZE:
        raise ValueError(
            f"棋盤應有 {BOARD_SIZE} 格，目前只有 {len(board)} 格"
        )

    # 確認特殊位置存在，避免後續事件找不到對應格子。
    required_types = {"start", "prison", "parking", "jail"}
    existing_types = {tile.tile_type for tile in board}
    missing_types = required_types - existing_types

    if missing_types:
        raise ValueError(
            f"棋盤缺少必要格子類型：{', '.join(sorted(missing_types))}"
        )

    return board


def initialize_game():
    """初始化遊戲，建立玩家、棋盤與電廠。"""
    players = create_players()
    board = create_board()
    plants = create_power_plants()

    return Game(players, board, plants)


# ==================================================
# 三、玩家編號與擲骰
# ==================================================

def get_player_index(player, game):
    """依照玩家物件身分取得玩家編號；找不到時明確報錯。"""
    for i, p in enumerate(game.players):
        if p is player:
            return i

    raise ValueError("找不到該玩家，請檢查遊戲中的玩家資料。")


def roll_dice():
    """擲兩顆骰子，回傳兩顆骰子的點數。"""
    dice1 = random.randint(1, 6)
    dice2 = random.randint(1, 6)

    return dice1, dice2


def determine_player_order(game):
    """依照玩家擲骰總和由大到小決定遊戲順序。"""
    results = []

    print("\n========== 決定遊戲順序 ==========")

    for player in game.players:
        dice1, dice2 = roll_dice()
        total = dice1 + dice2

        results.append((total, player))

        print(
            f"{player.name} 擲出 {dice1}、{dice2}，"
            f"總和為 {total}"
        )

    results.sort(key=lambda x: x[0], reverse=True)

    game.players = [player for total, player in results]

    print("\n遊戲順序：")

    for i, player in enumerate(game.players):
        print(f"{i + 1}. {player.name}（{PLAYER_COLORS[i]}）")


# ==================================================
# 四、電力與電廠管理
# ==================================================

def update_player_power(player, amount):
    """增加或減少玩家電力，電力最低為 0。"""
    if not isinstance(amount, int):
        raise TypeError("電力變動量必須是整數。")

    player.power = max(0, player.power + amount)


def check_sufficient_power(player, amount):
    """檢查玩家電力是否足夠支付指定金額。"""
    if not isinstance(amount, int) or amount < 0:
        raise ValueError("支付金額必須是非負整數。")

    return player.power >= amount


def set_skip_turn(player):
    """設定玩家下一回合不能移動。"""
    player.skip_turn = True


def pay_power(player, amount):
    """
    支付指定電力。
    電力不足時不扣除任何電力，並設定下一回合不能移動。
    """
    if not isinstance(amount, int) or amount < 0:
        raise ValueError("支付金額必須是非負整數。")

    if check_sufficient_power(player, amount):
        update_player_power(player, -amount)
        print(f"{player.name} 支付 {amount} 電力。")
        return True

    print(f"{player.name} 電力不足，無法支付 {amount}。")
    set_skip_turn(player)

    return False


def check_skip_turn(player):
    """檢查玩家是否需要跳過本回合。"""
    if player.skip_turn:
        player.skip_turn = False
        print(f"{player.name} 本回合不能移動。")
        return True

    return False


def get_owned_plants(player, game):
    """取得玩家目前擁有的電廠名稱。"""
    player_index = get_player_index(player, game)

    return [
        name
        for name, plant in game.plants.items()
        if plant.owner == player_index
    ]


def buy_power_plant(player, game, plant_name):
    """購買尚未被其他玩家擁有的電廠。"""
    if plant_name not in game.plants:
        raise ValueError(f"不存在的電廠：{plant_name}")

    plant = game.plants[plant_name]
    player_index = get_player_index(player, game)

    if plant.owner is not None:
        return False

    # 【修正】買不起電廠只是無法購買，不應該因此被罰停一回合
    if not check_sufficient_power(player, plant.price):
        print(f"{player.name} 電力不足，無法購買{plant_name}電廠。")
        return False

    while True:
        answer = input(
            f"是否花費 {plant.price} 電力購買"
            f"{plant_name}電廠？(y/n)："
        ).strip().lower()

        if answer in ("y", "n"):
            break

        print("輸入錯誤，請輸入 y 或 n。")

    if answer == "y":
        update_player_power(player, -plant.price)
        plant.owner = player_index

        print(f"{player.name} 成功購買{plant_name}電廠！")
        return True

    print(f"{player.name} 選擇不購買{plant_name}電廠。")
    return False


def lose_power_plant(player, game, plant_name):
    """取消玩家指定電廠的所有權。"""
    plant = game.plants[plant_name]
    player_index = get_player_index(player, game)

    if plant.owner == player_index:
        plant.owner = None
        print(f"{player.name} 失去{plant_name}電廠！")


# ==================================================
# 五、電廠收入與天氣效果
# ==================================================

def gain_plant_power(player, game, plant_name):
    """經過或停留在自己的電廠時取得收入，並套用天氣效果。"""
    plant = game.plants[plant_name]
    player_index = get_player_index(player, game)

    if plant.owner != player_index:
        return

    income = plant.income

    if plant_name == "太陽能":
        effect = player.weather_effects.pop("太陽能", None)

        if effect == "double":
            income *= 2

        elif effect == "zero":
            income = 0

    elif plant_name == "風力":
        effect = player.weather_effects.pop("風力", None)

        if effect == "double":
            income *= 2

        elif effect == "zero":
            income = 0

        elif player.weather_effects.get("風力或洋流") == "double":
            income *= 2
            player.weather_effects.pop("風力或洋流")

    elif plant_name == "洋流":
        if player.weather_effects.get("風力或洋流") == "double":
            income *= 2
            player.weather_effects.pop("風力或洋流")

    update_player_power(player, income)

    print(
        f"{player.name} 的{plant_name}電廠發電，"
        f"獲得 {income} 電力。"
    )


def handle_weather_event(player, tile):
    """設定天氣效果，並在下一次符合條件的發電時使用。"""
    weather = tile.name

    if weather == "晴天":
        player.weather_effects["太陽能"] = "double"
        print("晴天：下次太陽能發電收入加倍。")

    elif weather == "陰天":
        player.weather_effects["太陽能"] = "zero"
        print("陰天：下次太陽能發電收入為 0。")

    elif weather == "背風":
        player.weather_effects["風力"] = "zero"
        print("背風：下次風力發電收入為 0。")

    elif weather == "季風":
        player.weather_effects["風力或洋流"] = "double"
        print("季風：下次風力或洋流其中一種發電收入加倍。")


# ==================================================
# 六、移動方式與棋盤移動
# ==================================================

def calculate_movement(player, dice1, dice2):
    """
    計算玩家移動步數。
    一般回合使用兩顆骰子總和。
    擁有自選權時，可選第一顆、第二顆或兩顆總和。
    自選權使用一次後消耗。
    """
    total = dice1 + dice2

    if not player.custom_move:
        print(f"一般移動：{dice1} + {dice2} = {total}")
        return total

    print("\n你擁有一次自選移動權！")
    print(f"第一顆骰子：{dice1}")
    print(f"第二顆骰子：{dice2}")
    print(f"兩顆骰子總和：{total}")

    while True:
        choice = input(
            "請選擇移動方式："
            "1. 第一顆骰子  "
            "2. 第二顆骰子  "
            "3. 兩顆骰子總和："
        ).strip()

        if choice == "1":
            steps = dice1
            break

        elif choice == "2":
            steps = dice2
            break

        elif choice == "3":
            steps = total
            break

        else:
            print("輸入錯誤，請輸入 1、2 或 3。")

    player.custom_move = False

    print(f"本回合移動 {steps} 格，自選權已使用。")

    return steps


def check_start_position(old_position, steps):
    """檢查移動時是否經過起點，不給予額外電力。"""
    return old_position + steps >= BOARD_SIZE


def move_player(player, steps, game):
    """移動玩家，途中經過自己的電廠時取得收入。"""
    if not isinstance(steps, int) or steps < 1:
        raise ValueError("移動步數必須是正整數。")

    if not 0 <= player.position < len(game.board):
        raise ValueError("玩家目前位置超出棋盤範圍。")

    old_position = player.position

    for i in range(steps):
        player.position = (player.position + 1) % BOARD_SIZE

        # 最後停留的格子留待事件處理，避免重複取得收入
        if i != steps - 1:
            tile = game.board[player.position]

            if tile.tile_type == "plant":
                gain_plant_power(player, game, tile.name)

    if check_start_position(old_position, steps):
        print("經過起點，不獲得額外電力。")

    print(
        f"{player.name} 移動 {steps} 格，"
        f"目前位於第 {player.position} 格："
        f"{game.board[player.position].name}"
    )


# ==================================================
# 七、普通格與電廠格
# ==================================================

def handle_normal_tile(player, tile):
    """處理普通電力增加或減少格。"""
    update_player_power(player, tile.value)

    if tile.value > 0:
        print(f"{player.name} 獲得 {tile.value} 電力。")

    elif tile.value < 0:
        print(f"{player.name} 減少 {abs(tile.value)} 電力。")

    print(f"目前電力：{player.power}")


def handle_plant_tile(player, game, tile):
    """處理電廠格：自己的電廠取得收入，無主電廠可以購買。"""
    plant = game.plants[tile.name]
    player_index = get_player_index(player, game)

    if plant.owner is None:
        print(
            f"{tile.name}電廠尚未有人擁有，"
            f"價格 {plant.price}，收入 {plant.income}。"
        )

        buy_power_plant(player, game, tile.name)

    elif plant.owner == player_index:
        gain_plant_power(player, game, tile.name)

    else:
        owner = game.players[plant.owner]
        print(f"{tile.name}電廠由{owner.name}擁有，沒有額外效果。")


# ==================================================
# 八、特殊事件
# ==================================================

def handle_exchange(player, game):
    """選擇另一位玩家，交換兩人的位置。"""
    others = [p for p in game.players if p is not player]

    print("\n可交換位置的玩家：")

    for i, other in enumerate(others):
        print(f"{i + 1}. {other.name}")

    while True:
        try:
            choice = int(input("請選擇交換對象："))

            if 1 <= choice <= len(others):
                target = others[choice - 1]
                break

        except ValueError:
            pass

        print("輸入錯誤，請重新選擇。")

    player.position, target.position = (
        target.position,
        player.position
    )

    print(f"{player.name} 與 {target.name} 交換位置！")


def handle_custom_move(player):
    """踩到自選格後，取得下一個可移動回合的一次自選權。"""
    player.custom_move = True

    print(
        f"{player.name} 取得自選移動權！"
        "下一個可以移動的回合可選擇骰子。"
    )


def handle_carbon_tax(game):
    """擁有火力電廠的玩家支付 50 電力。"""
    print("觸發碳稅事件！擁有火力電廠的玩家支付 50 電力。")

    fire_owner = game.plants["火力"].owner

    if fire_owner is not None:
        player = game.players[fire_owner]
        pay_power(player, 50)
    else:
        print("目前沒有玩家擁有火力電廠，不需支付碳稅。")


def handle_donation(player, game):
    """電力最低的兩位其他玩家各獲得 20 電力。"""
    others = [p for p in game.players if p is not player]
    others.sort(key=lambda p: p.power)

    recipients = others[:2]

    print("捐贈事件！電力最低的兩位其他玩家各獲得 20 電力。")

    for target in recipients:
        update_player_power(target, 20)
        print(f"{target.name} 獲得 20 電力。")


def handle_earthquake(game):
    """地震：所有玩家失去核能及火力電廠。"""
    print("發生地震！核能及火力電廠失去所有權。")

    for plant_name in ["核能", "火力"]:
        plant = game.plants[plant_name]

        if plant.owner is not None:
            owner = game.players[plant.owner]
            lose_power_plant(owner, game, plant_name)


def handle_typhoon(game):
    """颱風：所有玩家失去風力及太陽能電廠。"""
    print("發生颱風！風力及太陽能電廠失去所有權。")

    for plant_name in ["風力", "太陽能"]:
        plant = game.plants[plant_name]

        if plant.owner is not None:
            owner = game.players[plant.owner]
            lose_power_plant(owner, game, plant_name)


def handle_jail(player, game):
    """入獄：移動至監獄，並隨機失去一座自己擁有的電廠。"""
    print(f"{player.name} 入獄！")

    # 【修正】不再把監獄位置寫死為 11，改成從棋盤中找出監獄格
    prison_position = next(
        (
            i for i, tile in enumerate(game.board)
            if tile.tile_type == "prison"
        ),
        None
    )

    if prison_position is None:
        raise ValueError("棋盤缺少監獄格，無法處理入獄事件。")

    player.position = prison_position

    owned = get_owned_plants(player, game)

    if owned:
        lost_plant = random.choice(owned)
        lose_power_plant(player, game, lost_plant)

    else:
        print(f"{player.name} 沒有電廠，不會失去電廠。")


# ==================================================
# 九、角落格事件
# ==================================================

def handle_corner_tile(player, tile, game):
    """處理監獄、停車場及入獄等特殊角落格。"""
    if tile.tile_type == "prison":
        print(f"{player.name} 停留在監獄格。")

    elif tile.tile_type == "parking":
        print(f"{player.name} 停在停車場，下回合不能移動。")
        set_skip_turn(player)

    elif tile.tile_type == "jail":
        handle_jail(player, game)


# ==================================================
# 十、事件格統一處理
# ==================================================

def handle_tile_event(player, tile, game):
    """依照格子類型執行對應事件。"""
    if tile.tile_type == "normal":
        handle_normal_tile(player, tile)

    elif tile.tile_type == "plant":
        handle_plant_tile(player, game, tile)

    elif tile.tile_type == "weather":
        handle_weather_event(player, tile)

    elif tile.tile_type == "event":

        if tile.name == "交換":
            handle_exchange(player, game)

        elif tile.name == "自選":
            handle_custom_move(player)

        elif tile.name == "碳稅":
            handle_carbon_tax(game)

        elif tile.name == "捐贈":
            handle_donation(player, game)

        elif tile.name == "地震":
            handle_earthquake(game)

        elif tile.name == "颱風":
            handle_typhoon(game)

    elif tile.tile_type in ["prison", "parking", "jail"]:
        handle_corner_tile(player, tile, game)


def check_tile_type(player, game):
    """判斷玩家目前所在格子並執行該格效果。"""
    tile = game.board[player.position]

    print(f"\n{player.name} 踩到：{tile.name}")

    handle_tile_event(player, tile, game)


# ==================================================
# 十一、遊戲狀態顯示
# ==================================================

def display_player_info(player, game):
    """顯示單一玩家的電力、位置及電廠。"""
    owned = get_owned_plants(player, game)

    print(f"\n玩家：{player.name}")
    print(f"電力：{player.power}")

    print(
        f"位置：第 {player.position} 格"
        f"（{game.board[player.position].name}）"
    )

    print(f"擁有電廠：{', '.join(owned) if owned else '無'}")


def display_game_status(game):
    """顯示所有玩家目前的遊戲狀態。"""
    print("\n========== 遊戲狀態 ==========")
    print(f"目前第 {game.round} / {game.total_rounds} 回合")

    for player in game.players:
        display_player_info(player, game)

    print("\n========== 電廠所有權 ==========")

    for plant in game.plants.values():

        if plant.owner is None:
            owner_name = "無人擁有"
        else:
            owner_name = game.players[plant.owner].name

        print(
            f"{plant.name}：{owner_name} "
            f"（價格 {plant.price}／收入 {plant.income}）"
        )


# ==================================================
# 十二、圖形化棋盤
# （必須定義在 start_game 被呼叫之前）
# ==================================================

def get_tile_coordinates(index):
    """依照格子編號，取得棋盤上的格子座標（欄, 列）。
    0~11 左邊由下往上；11~22 上方由左往右；
    22~33 右邊由上往下；33~43 下方由右往左。"""

    if index <= 11:
        return (0, index)

    elif index <= 22:
        return (index - 11, 11)

    elif index <= 33:
        return (11, 33 - index)

    else:
        return (44 - index, 0)


def draw_board(screen, board):
    """繪製 44 格棋盤（只需畫一次）。"""

    drawer = turtle.Turtle()
    drawer.speed(0)
    drawer.hideturtle()
    drawer.penup()
    drawer.pencolor("black")

    colors = {
        "start": "lightgreen",
        "normal": "white",
        "plant": "lightblue",
        "weather": "lightyellow",
        "event": "plum",
        "prison": "lightcoral",
        "parking": "lightgray",
        "jail": "orange"
    }

    for i, tile in enumerate(board):

        x, y = get_tile_coordinates(i)

        px = START_X + x * TILE_SIZE
        py = START_Y + y * TILE_SIZE

        drawer.goto(px, py)
        drawer.fillcolor(colors.get(tile.tile_type, "white"))

        drawer.begin_fill()

        for _ in range(4):
            drawer.pendown()
            drawer.forward(TILE_SIZE)
            drawer.left(90)

        drawer.end_fill()
        drawer.penup()

        # 顯示格子編號
        drawer.goto(px + 4, py + 34)
        drawer.write(str(i), font=("Arial", 7, "normal"))

        # 顯示格子名稱
        drawer.goto(px + 4, py + 15)
        drawer.write(
            tile.name,
            font=(FONT_NAME, 7, "normal")
        )

    # 棋盤中央標題（置中對齊）
    center_x = START_X + 6 * TILE_SIZE
    center_y = START_Y + 6 * TILE_SIZE

    drawer.goto(center_x, center_y + 20)
    drawer.write(
        "電力大富翁",
        align="center",
        font=(FONT_NAME, 24, "bold")
    )

    screen.update()


def draw_legend(screen, players):
    """在棋盤中央顯示玩家顏色對照，方便辨識標記。"""

    legend = turtle.Turtle()
    legend.speed(0)
    legend.hideturtle()
    legend.penup()

    center_x = START_X + 6 * TILE_SIZE
    center_y = START_Y + 6 * TILE_SIZE

    for i, player in enumerate(players):
        y = center_y - 20 - i * 28

        legend.goto(center_x - 80, y)
        legend.dot(14, PLAYER_COLORS[i])

        legend.goto(center_x - 65, y - 9)
        legend.color("black")
        legend.write(
            player.name,
            font=(FONT_NAME, 12, "normal")
        )

    screen.update()


def draw_players(screen, marker, players):
    """清除舊標記，依照玩家位置重新蓋上顏色標記。
    每位玩家在格子內有固定的橫向位置，同格時也不會重疊。"""

    marker.clearstamps()

    for i, player in enumerate(players):

        x, y = get_tile_coordinates(player.position)

        px = START_X + x * TILE_SIZE + 8 + i * 8
        py = START_Y + y * TILE_SIZE + 7

        marker.goto(px, py)
        marker.color(PLAYER_COLORS[i])
        marker.stamp()

    screen.update()


def initialize_graphics(game):
    """建立圖形視窗，繪製棋盤與圖例，並回傳 (screen, marker)。"""

    screen = turtle.Screen()
    screen.setup(width=900, height=850)
    screen.title("電力大富翁")
    screen.bgcolor("white")
    screen.tracer(0)

    draw_board(screen, game.board)
    draw_legend(screen, game.players)

    # 玩家標記只建立一次，之後重複使用
    marker = turtle.Turtle()
    marker.hideturtle()
    marker.speed(0)
    marker.shape("circle")
    marker.shapesize(0.45)
    marker.penup()

    draw_players(screen, marker, game.players)

    return screen, marker


def update_graphics(screen, marker, game):
    """只更新玩家標記，不需要重畫整個棋盤。"""
    if screen is None:      # 純文字模式，沒有圖形視窗
        return

    draw_players(screen, marker, game.players)


# ==================================================
# 十三、玩家回合與遊戲流程
# ==================================================

def take_turn(player, game):
    """執行一位玩家的回合。"""
    print("\n" + "=" * 40)
    print(f"輪到 {player.name}")

    # 被設定跳過回合時，不擲骰、不移動
    if check_skip_turn(player):
        return

    input("按 Enter 擲骰子……")

    dice1, dice2 = roll_dice()

    print(f"擲出骰子：{dice1}、{dice2}")

    steps = calculate_movement(player, dice1, dice2)

    move_player(player, steps, game)

    check_tile_type(player, game)

    print(f"\n{player.name} 目前電力：{player.power}")


def play_round(game, screen, marker):
    """執行一個完整回合，所有玩家依序行動。"""
    print("\n" + "#" * 40)
    print(f"第 {game.round} 回合開始")
    print("#" * 40)

    for player in game.players:
        take_turn(player, game)

        # 每位玩家行動後立即更新畫面
        update_graphics(screen, marker, game)

    display_game_status(game)

    game.round += 1


# ==================================================
# 十四、遊戲結束與勝負判定
# ==================================================

def check_game_over(game):
    """檢查是否完成全部 30 回合。"""
    return game.round > game.total_rounds


def calculate_final_scores(game):
    """取得所有玩家的最終電力分數。"""
    return {
        player.name: player.power
        for player in game.players
    }


def determine_winner(game):
    """判定最高電力玩家，最高分相同者共同獲勝。"""
    scores = calculate_final_scores(game)

    highest = max(scores.values())

    winners = [
        name
        for name, score in scores.items()
        if score == highest
    ]

    print("\n========== 遊戲結束 ==========")
    print("最終分數：")

    for name, score in scores.items():
        print(f"{name}：{score} 電力")

    if len(winners) == 1:
        print(f"\n恭喜 {winners[0]} 獲勝！")

    else:
        print(f"\n平手！共同獲勝者：{'、'.join(winners)}")

    return winners


# ==================================================
# 十五、主程式
# （main 區塊必須放在檔案最後面）
# ==================================================

def start_game():
    """初始化遊戲、顯示棋盤並進行遊戲。"""

    game = initialize_game()

    determine_player_order(game)

    # 開啟圖形視窗；沒有圖形環境（如線上 IDE）時改用純文字模式
    try:
        screen, marker = initialize_graphics(game)
    except (tkinter.TclError, turtle.Terminator):
        screen, marker = None, None
        print("\n【提示】無法開啟圖形視窗，已改用純文字模式進行遊戲。")
        print("若想看到圖形棋盤，請在自己電腦的 Python 環境執行。")

    display_game_status(game)

    try:
        while not check_game_over(game):
            play_round(game, screen, marker)

        determine_winner(game)

    except (turtle.Terminator, tkinter.TclError):
        # 遊戲途中直接關閉圖形視窗時，正常結束而不噴錯誤
        print("\n圖形視窗已關閉，遊戲中止。")
        return

    if screen is not None:
        print("\n請關閉圖形視窗以結束程式。")
        screen.mainloop()


if __name__ == "__main__":
    try:
        start_game()
    except EOFError:
        print("\n輸入已結束，遊戲停止。")
