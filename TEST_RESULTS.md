# 歷史版本測試紀錄（V2.0）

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


# V4.0 修正版複測（檢查後）

測試日期：2026-12-01，環境已安裝 Flask。

## 通過
- `python -m py_compile`：`app.py`、`game/rules.py`、`tests/test_rules.py`、`power_monopoly_improved.py`。
- `python -m unittest discover -s tests -v`：26 項全部通過（含 3 項 Flask API 測試）。
- 400 局隨機完整對局（2～5 人、起始 0／100、買不起停／不停）：全數正常結束，電力恆 ≥ 0、電廠持有者恆有效。
- Node.js `node --check` 6 個模組通過；ESLint（`no-undef` 等錯誤規則）0 錯誤。
- 前端 `$('id')` 所引用的 DOM id 皆存在於 `index.html`；`world`／`hud`／`director` 跨模組呼叫的方法皆有定義；規則事件類型皆有導演處理。

## 仍未執行
- Windows Chrome／GPU 實機視覺與操作驗收、Render 部署。
