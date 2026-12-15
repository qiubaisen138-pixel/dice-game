# 發電廠｜開發進度

## 本次階段

**V4.0：運鏡、光影、特效及測試**

本次以使用者提供的 V3.0 ZIP 專案為基礎，只處理第四階段指定的攝影機取景、光影品質、場景更新穩定性與測試文件。保留 Flask 遊戲狀態機、JSON API、44 格棋盤、八種電廠、既有玩家棋偶、動畫及遊戲規則；沒有重新生成專案，也沒有提前進入下一階段。

## 本階段完成的功能

- 新增 `focusTiles()` 多目標鏡頭聚焦：依受影響格子的中心位置與彼此距離計算取景中心及鏡頭距離。
- `closeup()` 改由多目標聚焦方法處理，單格事件維持原有呼叫介面。
- 天氣事件在自動運鏡開啟時，先聚焦受影響電廠、播放既有天氣光效，再返回原本視角。
- 地震及颱風事件可同時聚焦事件指定的多座電廠，保留既有震動、波紋、電廠晃動及權屬重置演出，完成後返回原視角。
- 關閉自動運鏡時，事件不會強制切換鏡頭；玩家手動視角設定仍可保留。
- 擴大方向光陰影相機的涵蓋範圍，降低鏡頭聚焦時棋盤與電廠陰影被裁切的機率。
- 視窗大小改變時同步更新主相機及取景計算相機的 aspect 與投影矩陣。
- 動畫迴圈加入影格時間差上限，降低瀏覽器背景分頁恢復後出現過大時間差的影響。
- 更新 README，記錄 V4.0 功能與檢查指令。

## 修改過的檔案

- `static/js/scene.js`
  - 擴大方向光陰影相機範圍。
  - 新增多格目標取景 `focusTiles()`，並調整 `closeup()`。
  - 同步更新取景相機的視窗比例。
  - 動畫迴圈加入影格時間差上限。
- `static/js/director.js`
  - 天氣事件加入目標聚焦及視角復原。
  - 地震／颱風改為多電廠共同取景，演出後返回原視角。
- `README.md`
  - 新增 V4.0 功能與測試方式。
- `PROGRESS.md`
  - 更新為 V4.0 階段紀錄。
- `TEST_RESULTS.md`
  - 新增本次實際測試結果。

未修改：`app.py`、`game/`、`tests/`、`static/js/api.js`、`main.js`、`models.js`、`hud.js`、`static/index.html`、`static/css/style.css`、Three.js vendor、原始 Python 程式副本及依賴設定。遊戲規則與 API 未變更。

## 實際測試結果

測試日期：2026-12-01。

| 測試項目 | 實際結果 |
|---|---|
| Python `py_compile`：`app.py`、`game/rules.py`、`tests/test_rules.py` | 通過 |
| Node.js v22.16.0 `node --check`：`static/js/` 全部 6 個模組 | 全部通過 |
| `python -m unittest discover -s tests -v` | 共 26 項：23 項通過、3 項 API 測試錯誤；原因是環境缺少 Flask（`ModuleNotFoundError: No module named 'flask'`） |
| 棋盤及規則測試 | 23 項通過，涵蓋 44 格、八種電廠、天氣、災害、購買、碳稅、捐贈、移動、交換、停車、入獄與終局 |
| Chromium Headless WebGL 啟動檢查 | 未完成；目前容器 EGL／ANGLE 初始化失敗且程序逾時，未取得可驗收畫面 |
| Windows Chrome 實機視覺與操作驗收 | 未執行 |
| Render 部署 | 未執行 |

以上只將實際成功執行的檢查列為通過。JavaScript 語法檢查不等於 WebGL 場景、鏡頭動畫或 GPU 效能通過實機驗收。

## 尚未完成的功能／驗收限制

- 尚未在 Windows Chrome 驗證多目標鏡頭構圖、視角切換、事件聚焦及回復是否符合實際畫面預期。
- 尚未實機確認不同螢幕比例下棋盤是否完整入鏡，以及資訊面板縮放後的視覺品質。
- 尚未以實際 GPU 量測高／低效能模式的幀率、陰影成本及長時間遊玩資源使用量。
- Flask 未安裝於目前執行環境，3 項 API 測試未能執行；需在安裝 `requirements.txt` 的環境重跑完整測試。
- Chromium Headless WebGL 因 EGL／ANGLE 初始化失敗而未能提供瀏覽器畫面測試。
- Render 部署未執行。

## 下一階段建議（等待使用者指示）

1. 在 Windows Chrome 啟動遊戲，逐一驗收全景／俯視切換、自動運鏡開關、天氣聚焦、地震／颱風多目標取景及視角恢復。
2. 使用不同解析度與低效能模式進行完整 30 回合遊玩，確認效能與畫面縮放。
3. 在已安裝 Flask 的環境執行完整 API 測試，並視需要進行 Render 部署驗收。

**V4.0 本次程式修改及可執行的自動檢查已完成；瀏覽器實機驗收仍待 Windows 環境。依使用者要求，本階段到此停止，不自行進入其他階段，等待指示。**


## V4.0 後續修正：全體共用天氣（2026-12-08）

### 完成內容
- 天氣狀態由 `PowerGame.weather_effects` 統一管理，不再綁定觸發事件的玩家。
- 任一玩家觸發天氣後，所有玩家的符合條件電廠都會受到影響。
- 同一電廠類型的新天氣效果會覆蓋舊效果；晴天／陰天互相覆蓋，季風／背風對風力的效果互相覆蓋。
- 季風仍維持「風力或洋流其中一種」先發電即消耗一次的規則。
- 天氣面板改為顯示單一「全體共用天氣」清單。
- 新增跨玩家天氣套用、覆蓋及消耗測試。

### 修改檔案
- `game/rules.py`
- `static/js/hud.js`
- `static/js/director.js`
- `tests/test_rules.py`
- `PROGRESS.md`
- `TEST_RESULTS.md`

### 驗證
- 以 `python -m unittest discover -s tests -v` 執行規則測試；結果見 `TEST_RESULTS.md`。
- JavaScript 語法檢查結果見 `TEST_RESULTS.md`。


## 後續規則調整：起始電力改為 100（2026-12-08）

- 依使用者指定，所有玩家開局電力由 0 改為 100。
- 其餘遊戲規則、全體共用天氣機制、回合數、電廠價格與收益均不變。
- 更新 `game/rules.py`、`app.py`、`static/index.html`、`static/js/main.js`、`README.md`。
- 新局 API 未傳入 `start_power` 時預設為 100；目前正式開局配置固定為 100。
- 已新增起始電力測試；測試結果記錄於 `TEST_RESULTS.md`。


## 檔案檢查與修正（2026-12-15）

- 修正 `Procfile`（字面 `\n` 導致 gunicorn 啟動失敗）、`launch_game.bat`（BOM、LF、全域 pip）。
- 刪除兩個亂碼檔名的重複 `.bat`。
- 統一起始電力為固定 100（`game/rules.py` 的 `START_POWER`），修正過時的規則說明文字。
- `app.py` 讀取遊戲狀態時加鎖；伺服器端新增玩家名稱 12 字上限。
- `static/js/main.js` 規則視窗的買不起電廠說明改為依設定顯示。
- 新增 5 項測試。細節見 `README.md` 第 12 節。
