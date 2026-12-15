# V2.0 測試結果

測試日期：2026-12-01（執行環境時間）

## 通過
- `python -m py_compile app.py game/rules.py tests/test_rules.py`：通過。
- `python -m unittest test_rules.BoardTests test_rules.RuleTests`：23 項通過。
- Node.js v22.16.0 `node --check`：`api.js`、`director.js`、`hud.js`、`main.js`、`models.js`、`scene.js` 共 6 個模組全部通過。

## 未通過／未完成
- 完整 `unittest discover`：共執行 26 項，23 項通過、3 項 API 測試因 `ModuleNotFoundError: No module named 'flask'` 無法執行。
- 嘗試安裝 Flask：套件來源連線失敗，無法安裝。
- Chromium headless 3D 測試：WebGL/EGL 初始化錯誤，截圖程序逾時；未取得可供驗收的畫面。
- Windows Chrome 實機操作與視覺測試：未執行。
- Render 部署：未執行。

以上未完成項目不得視為通過。詳情及下一階段建議見 `PROGRESS.md`。


# V3.0 動畫及互動演出測試結果

測試日期：2026-12-01

## 通過
- Python `py_compile`：`app.py`、`game/rules.py`、`tests/test_rules.py`。
- Node.js `node --check`：`api.js`、`director.js`、`hud.js`、`main.js`、`models.js`、`scene.js` 共 6 個模組。
- `python -m unittest test_rules.BoardTests test_rules.RuleTests -v`：23 項通過。

## 未通過／未完成
- 完整 `python -m unittest discover -s tests -v`：26 項中 23 項通過、3 項 API 測試因 `ModuleNotFoundError: No module named 'flask'` 錯誤，API 測試未能執行。
- Three.js 瀏覽器實際動畫與 GPU 資源檢查：未執行。
- Windows Chrome 實機視覺及操作測試：未執行。
- Render 部署：未執行。

注意：JavaScript 語法檢查僅確認語法可解析，不代表 WebGL 畫面、動畫時間或 GPU 效能已通過實機驗收。

# V4.0 運鏡、光影、特效及測試結果

測試日期：2026-12-01

## 通過
- `python -m py_compile app.py game/rules.py tests/test_rules.py`：通過。
- Node.js v22.16.0 `node --check`：`api.js`、`director.js`、`hud.js`、`main.js`、`models.js`、`scene.js` 共 6 個模組全部通過。
- `python -m unittest discover -s tests -v`：26 項中 23 項規則測試通過。

## 未通過／未完成
- 完整 unittest 的 3 項 API 測試因環境缺少 Flask（`ModuleNotFoundError`）而錯誤，未能執行 API 驗證。
- Chromium Headless WebGL 測試因 EGL／ANGLE 初始化失敗並逾時，未取得可供驗收的頁面畫面。
- Windows Chrome 實機視覺、操作、視窗縮放及 GPU 效能測試未執行。
- Render 部署未執行。

## 測試聲明
Node.js 語法檢查只能確認模組可解析；不能證明 Three.js 場景能在實際 GPU 正常繪製，也不能代替 Windows Chrome 實機驗收。未執行項目不視為通過。


## 2026-12-08 全體共用天氣修正測試

- `python -m unittest tests.test_rules.BoardTests tests.test_rules.RuleTests -v`：**26 項通過**。包含新增的跨玩家套用、同類效果覆蓋、季風跨玩家消耗測試。
- `node --check static/js/*.js`（逐檔執行）：**全部通過**。
- `python -m py_compile game/rules.py app.py`：**通過**。
- 完整 `python -m unittest discover -s tests -v`：規則及棋盤測試通過，但 3 項 Flask API 測試因目前執行環境未安裝 Flask（`ModuleNotFoundError: No module named 'flask'`）而無法執行；不能視為 API 測試通過。
- Windows Chrome／WebGL 實機驗收：本次未執行。

## 2026-12-08 起始電力調整測試

- 修改：每位玩家開局電力固定為 100；其餘遊戲規則維持不變。
- 新增測試：`test_default_starting_power_is_100_for_every_player`，確認三位玩家建立新局後皆為 100，且設定值為 100。
- Python 規則測試：新增測試通過；本次完整執行共 30 項，其中 27 項通過，3 項 Flask API 測試因執行環境未安裝 Flask（`ModuleNotFoundError: No module named 'flask'`）而無法執行。
- Python 編譯檢查：`game/rules.py`、`app.py` 通過。
- JavaScript 語法檢查：`static/js/main.js` 通過 `node --check`。
- Windows Chrome 實機測試：未執行。


## 2026-12-15 檔案檢查與修正後測試

- `python -m unittest discover -s tests -v`（已安裝 Flask）：**37 項全部通過**，含原本無法執行的 Flask API 測試與本次新增的 5 項。
- `python -m py_compile app.py game/rules.py tests/test_rules.py`：通過。
- `node --check static/js/*.js`（逐檔）：6 個模組全部通過。
- `gunicorn app:app --workers 1 --threads 8`：可啟動；`GET /`、`GET /static/vendor/three.module.js` 回 200，`POST /api/new` 可開局。
- 未執行：Windows Chrome／WebGL 實機畫面與操作、Render 實際部署、Windows 批次檔實際執行（本環境為 Linux）。
