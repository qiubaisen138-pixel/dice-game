# TUE12 I 組｜發電廠 3D 網頁遊戲

以 Flask 作為遊戲規則與狀態的唯一權威來源，Three.js 負責 3D 棋盤、棋偶、電廠模型、攝影機與事件動畫。介面為繁體中文，可在 Windows Chrome 本機遊玩。

## 1. Windows 啟動方式

需求：Windows 10/11、Python 3.10 以上、Google Chrome。首次安裝需要網路下載 Flask；Gunicorn 僅在非 Windows 平台安裝，供 Render 使用。遊戲執行時不需要付費 API 或外部服務。

1. 解壓縮整個 `PowerPlant_V4.0` 資料夾。
2. 在 `PowerPlant_V4.0` 資料夾空白處開啟終端機。
3. 建立並啟用虛擬環境（建議）：

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

4. 安裝套件：

   ```powershell
   py -m pip install -r requirements.txt
   ```

5. 啟動：

   ```powershell
   py app.py
   ```

6. Chrome 開啟 `http://127.0.0.1:5000`。

也可在 Windows 直接雙擊 `啟動遊戲.bat`（自動建立虛擬環境並安裝套件）或 `launch_game.bat`。若 PowerShell 不允許啟用虛擬環境，可直接使用 `.venv\Scripts\python.exe app.py`。

## 2. 操作方式

- 開局輸入 2～5 位不重複玩家名稱。
- 依開局雙骰總和由大到小排序；同分依原輸入順序。
- 輪到玩家時按「擲骰子」，依畫面合法動作完成移動、購買或交換。
- 自選移動權可在下一次移動時選第一顆、第二顆或兩顆總和，使用後消耗。
- 可切換斜俯視／俯視、關閉自動運鏡、跳過動畫及啟用低效能模式。
- 30 回合結束後顯示排行，可按「再玩一局」重開。
- 鍵盤快捷鍵與滑鼠／觸控操作可在遊戲內「規則／版本說明」查看。

## 3. 專案結構

```text
PowerPlant_V4.0/
├─ app.py                     # Flask API、遊戲實例管理
├─ game/
│  ├─ __init__.py
│  └─ rules.py                # 權威規則、狀態機、事件與計分
├─ static/
│  ├─ index.html              # 網頁結構
│  ├─ css/style.css           # RWD 與 HUD 樣式
│  ├─ js/
│  │  ├─ api.js               # JSON API 封裝
│  │  ├─ main.js              # 開局、動作提交、狀態同步
│  │  ├─ scene.js             # Three.js 場景與攝影機
│  │  ├─ models.js            # 程序化棋偶、電廠與道具
│  │  ├─ director.js           # 事件動畫導演
│  │  └─ hud.js               # 玩家、電網、帳目與操作 UI
│  └─ vendor/three.module.js  # Three.js 本地模組
├─ tests/test_rules.py        # 規則與 API 自動測試
├─ power_monopoly_improved.py # 保留的原始 Python 程式副本
├─ three.LICENSE              # Three.js 授權
├─ requirements.txt
├─ Procfile                   # Render／Heroku 啟動指令
├─ launch_game.bat            # 簡易啟動（不建虛擬環境）
├─ 啟動遊戲.bat
├─ 測試遊戲.bat
├─ PROGRESS.md／TEST_RESULTS.md
└─ README.md
```

## 4. API

| 方法 | 路徑 | 用途 |
|---|---|---|
| POST | `/api/new` | 開局，建立遊戲狀態 |
| GET | `/api/state/<game_id>` | 取得權威狀態 |
| POST | `/api/action/<game_id>` | 提交擲骰、選移動、購買、交換 |
| POST | `/api/restart/<game_id>` | 以相同玩家及配置重新開局 |

動作請求帶有 `action_id` 與 `expected_version`。相同 `action_id` 的重送不會重複執行；版本過期回傳 409 與目前權威狀態。錯誤動作不播放成功動畫。Flask 管理骰子、玩家順序、資源、事件、回合與勝負。

## 5. 規則依據與差異紀錄

### 已能從原始 Python 程式確認

本專案內的 `power_monopoly_improved.py` 與獨立上傳的 `power_monopoly_improved(3).py` 位元內容相同。規則模組 `game/rules.py` 依此版本拆分為伺服器狀態機。

- 玩家：2～5 人；開局擲雙骰總和決定順序。
- 棋盤：44 格、索引 0～43、順時針；角落為 0 起點、11 監獄、22 停車場、33 入獄。
- 電廠：核能 (120,100)、火力 (110,90)、水力 (100,80)、太陽能 (90,70)、風力 (80,60)、地熱 (70,50)、生質能 (60,40)、洋流 (50,30)，括號依序為價格與基本收入。
- 普通格：電力增減，電力最低為 0。
- 發電：經過自己電廠時發電；最後停留在自己電廠時也發電。落在無主電廠且電力足夠時進入購買決策。
- 天氣：晴天令下一次太陽能收益 ×2；陰天令下一次太陽能收益 ×0；背風令下一次風力收益 ×0；季風令下一次風力或洋流收益 ×2。效果由玩家持有，符合條件的下一次發電才消耗。
- 交換：選另一位玩家，交換兩人的位置；交換後不重新觸發落點格事件（依原函式只交換位置）。
- 自選：下次可移動回合選第一顆、第二顆或總和，使用一次後消耗。
- 碳稅：火力電廠持有人支付 50；支付不足時不扣電力並設定該玩家下一次不能移動。
- 捐贈：觸發者以外電力最低的兩位玩家各 +20；不足兩位時，對所有其他玩家發放。電力相同依目前玩家順序穩定排序。
- 地震：核能、火力電廠解除所有權；颱風：風力、太陽能電廠解除所有權。
- 停車場：設定下一次不能移動；入獄：移至監獄並隨機失去一座自己擁有的電廠；停留監獄沒有額外效果。
- 經過起點不加電力；全體玩家各行動一次為一回合，共 30 回合；最終電力最高者獲勝，同分共同獲勝。

### 待組員確認／來源缺漏

| 項目 | 目前採用 | 依據／待確認 |
|---|---|---|
| 起始電力 | 0 | 原程式 `Player.power = 0`。未找到報告 PDF，尚無法確認報告是否另有設定。 |
| 30 回合定義 | 每位玩家各行動一次為一回合 | `play_round()` 逐一執行所有玩家後才增加 `game.round`。 |
| 棋盤第 20 格 | 暫用「電力 -10」 | 原程式註記為補上的格子；需組員確認實體手作棋盤／報告內容。 |
| 買不起電廠 | 不罰停 | improved 程式明確註記修正為不罰停。較早版本未隨本次附件提供。 |
| 碳稅支付不足 | 不扣除並停下一次移動 | `pay_power()` 的程式行為；需確認這是原作正式規則。 |
| 捐贈最低者同分 | 依玩家順序穩定排序 | 原程式排序未明訂同分處理，這是 Python 穩定排序的結果，需組員確認。 |
| 天氣有效期 | 等到下一次符合的發電才消耗 | `weather_effects.pop()`／`風力或洋流` 的實際程式行為。 |
| 地震與颱風 | 取消指定電廠所有權 | 以原始事件函式為準。 |
| 入獄 | 移到監獄並隨機失去一座自有電廠 | 原始 `handle_jail()` 行為。 |

**未能核對的來源：** 本次 ZIP 只有程式與網頁專案檔，沒有使用者提示詞中列出的期中報告 PDF、補充報告 PDF、第一週／第二週程式資料夾及學習單 TXT。因此目前不能提供 PDF 頁碼或學習單逐欄對照，也不能判定兩份 PDF 是否同一份。請將上述原始附件補入後再完成正式規則定稿。

### 暫行配置

- 正式預設：起始電力 0、買不起電廠不罰停。
- UI 可選起始電力 100，標示為測試配置，不視為正式原作規則。
- UI 可勾選「買不起電廠也停一回合」，用於測試早期行為，不作為預設。
- 固定骰序只在 `POWER_TEST=1` 測試模式開啟；一般遊玩仍使用隨機骰子。

## 6. Render 部署

專案根目錄已附 `Procfile`，Render Web Service 可使用以下設定：

- Runtime：Python
- Build Command：`pip install -r requirements.txt`
- Start Command：`gunicorn app:app --workers 1 --threads 4`（遊戲狀態存在程序記憶體，必須維持單一 worker）
- Root Directory：若將整個 ZIP 解壓後直接連接 Git，請設為 `PowerPlant_V4.0`；若已把此資料夾內容放在儲存庫根目錄，則留白。

本專案遊戲狀態目前存放在 Flask 程序記憶體中。Render 若重啟或擴增多個執行個體，進行中的遊戲不保證保留或跨執行個體同步；正式多人網路版需另加共享資料庫。本版定位為同機遊玩與單一 Web Service 執行個體。

## 7. 測試

在專案根目錄執行（先安裝 `requirements.txt`）：

```powershell
py -m pip install -r requirements.txt
py -m unittest discover -s tests -v
```

也可在 Windows 雙擊 `測試遊戲.bat`，自動建立虛擬環境、安裝 Flask 並執行完整測試。

測試涵蓋 44 格棋盤、八種電廠、購買與資源不足、天氣一次性效果、途經電廠收入、地震／颱風指定電廠、特殊移動、碳稅、捐贈、停車場、入獄、交換、30 回合終局、平手、API 過時版本與重複動作。

測試模式（只供開發驗收）：

```powershell
$env:POWER_TEST="1"
py app.py
```

此模式才會接受固定骰子並開啟測試用局面調整端點。正式遊玩請勿設定 `POWER_TEST=1`。

## 8. 已執行檢查與限制（V1.0 當時紀錄；最新結果見 TEST_RESULTS.md）

### 已在目前工作環境完成

- Python 語法編譯：`app.py`、`game/rules.py`、`tests/test_rules.py` 通過。
- JavaScript 語法檢查：`main.js`、`scene.js`、`models.js`、`director.js`、`hud.js`、`api.js` 通過 Node.js 檢查。
- 棋盤／規則測試：23 項通過，涵蓋 44 格、8 種電廠、購買、天氣、發電、事件、停車、入獄、交換、30 回合結算與隨機完整流程。
- 本次新增規則測試：捐贈觸發者電力低於 40 時設定停回合；火力電廠支付碳稅後剩餘電力低於 50 時設定停回合。
- JavaScript 語法檢查：`main.js`、`api.js`、`hud.js`、`scene.js`、`models.js`、`director.js` 通過 Node.js `--check`。

### 尚待 Windows Chrome 實機驗收

- Flask API 的 3 項自動測試：目前執行環境沒有 Flask，且無法連線下載套件，因此未執行。請在可連線的 Windows 電腦安裝 `requirements.txt` 後執行完整測試。
- Chrome 實際開局、完整 30 回合、重新開局與 3D 畫面：尚未完成實機驗收。
- 1280×720 與 390×844 畫面尺寸、快速連點、背景分頁恢復及低效能模式：尚待實機驗收。
- 期中報告 PDF、補充報告 PDF、第一／二週學習單未包含在原始 ZIP，無法完成文件與程式交叉核對。

**驗收聲明：** 本版已完成程式整理、規則測試與隨機流程測試；不將尚未執行的 Flask API 測試或 Chrome 實機測試標示為通過。
## 9. 授權

Three.js 以本資料夾 `three.LICENSE` 所附授權條款使用；本專案未要求付費 API。其他程式碼為本組專案整理與實作。


## V1.0 規則更新

依本次提供的規格，捐贈事件後若觸發者電力低於 40，設定其下一回合不能移動；碳稅支付成功後若火力電廠持有人剩餘電力低於 50，也設定下一回合不能移動。若電力不足以支付 50，則不扣電力並設定停回合。原棋盤格名稱「背風」對應規格中的「無風」效果。


## V2.0：3D 場景及角色

本版本在 V1.0 的既有 Flask + Three.js 專案上增補 3D 場景與模型，沒有變更遊戲規則或 API。

本階段內容：
- 海洋、島嶼地形、沙灘、淺水海岸與遠方雲團。
- 中央發電廠總部立體模型。
- 圓潤工程師棋偶、安全帽、表情與發光能源徽章。
- 保留八種電廠、權屬旗標、骰子及原有動畫系統。

Windows 本機啟動方式與 V1.0 相同：

1. 安裝 Python 及專案依賴：`python -m pip install -r requirements.txt`
2. 在 `3d-web` 目錄執行 `python app.py`，或使用 `launch_game.bat`。
3. 使用 Google Chrome 開啟 `http://127.0.0.1:5000`。

V2.0 測試狀態與尚未完成項目請見 `PROGRESS.md`。目前已完成 Python 語法檢查、23 項規則測試及 6 個 JavaScript 模組語法檢查；Flask API 與 Windows Chrome 實機測試尚未完成。


## 10. V3.0 動畫及互動演出

V3.0 沿用 V2.0 的 Flask + Three.js 專案與原有遊戲規則，增補下列動畫：

- 棋偶逐格跳躍時加入起跳伸展與落地壓縮。
- 交換位置時加入完整旋轉及彈跳，旋轉角度以動畫起始值插值。
- 玩家獲得電力、電廠發電及購買電廠時，出現對應顏色的能量粒子。
- 一次性特效移除時釋放 Three.js geometry、material 與貼圖資源。
- 低效能模式會減少能量粒子數量；跳過動畫仍以伺服器回傳狀態同步最終棋面。

本階段保留原有骰子翻滾、天氣光效、電廠購買旗標、地震／颱風波紋與晃動、碳稅提示及終局彩紙。

### V3.0 測試

已完成 Python 語法編譯、6 個 JavaScript 模組語法檢查及 23 項棋盤／規則測試。完整測試共 26 項，其中 3 項 Flask API 測試因目前執行環境未安裝 Flask 而無法執行。Windows Chrome 動畫實機測試、GPU 資源觀察及 Render 部署尚未執行。詳細結果以 `PROGRESS.md` 與 `TEST_RESULTS.md` 為準。

**本次以 V3.0 專案為基礎完成 V4.0 指定修改；V4.0 實際測試限制請見下方說明與 `PROGRESS.md`。**

## 11. V4.0：運鏡、光影、特效及測試

V4.0 以 V3.0 專案為基礎，僅調整 Three.js 場景與事件演出，不變更 Flask API、遊戲規則或原有動畫流程。

- 改善事件取景：新增多目標聚焦，可依事件目標間距調整鏡頭距離；地震／颱風會同時取景兩座受影響電廠，不再只對第一座電廠特寫。
- 天氣事件會在自動運鏡開啟時聚焦受影響電廠、播放天氣光效，再平順返回原本全景／俯視視角。
- 災害事件演出完成後返回原視角；關閉自動運鏡時不強制切換鏡頭。
- 擴大方向光陰影相機範圍，降低棋盤邊緣及事件聚焦時陰影裁切的機會。
- 視窗尺寸變更時同步更新主相機與取景計算相機的長寬比；動畫迴圈加入單影格時間差上限，避免背景分頁恢復時時間差突然過大。
- 保留低效能模式、跳過動畫及伺服器狀態同步機制。

### V4.0 檢查方式

```powershell
py -m py_compile app.py game/rules.py tests/test_rules.py
py -m unittest discover -s tests -v
```

前端模組可用 Node.js 檢查：

```powershell
Get-ChildItem static/js/*.js | ForEach-Object { node --check $_.FullName }
```

目前執行環境的實際測試限制及結果請見 `TEST_RESULTS.md` 與 `PROGRESS.md`。V4.0 未宣稱已完成 Windows Chrome／GPU 實機驗收。


## V4.0 修正版（檢查後更正）

- `Procfile` 內容原為字面 `\n`（反斜線＋n），已改為正確換行並指定 `--workers 1 --threads 4`。
- `啟動遊戲.bat`、`測試遊戲.bat` 原檔名在 ZIP 內為亂碼，已還原；三個 `.bat` 統一為 CRLF，並移除 `launch_game.bat` 開頭的 BOM。
- `app.py`：`/api/state`、`/api/restart`、測試端點改為在鎖內存取遊戲表。
- `main.js`：玩家名稱輸入框改以 DOM 屬性賦值，避免名稱含引號時破壞輸入欄；規則備註輸出改為跳脫。
- `scene.js`：移除未使用的 `blobShadow` 匯入與 `this.last`；影格時間差上限實際套用於塵粒動畫（原先只計算未使用）。
- 規則說明（`index.html`、`hud.js`、`RULES_NOTES`）補上碳稅後剩餘 <50、捐贈後自身 <40 會停一回合的規則，與程式行為一致。
