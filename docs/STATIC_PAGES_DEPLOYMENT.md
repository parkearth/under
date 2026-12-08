# GitHub Pages 全市分區資料版

網站仍使用 `https://parkearth.github.io/under/`。本版將已匯入的官方資料轉成 4,451 個 gzip 分區檔，約 62.6 MB、946,737 筆來源設施；手機只載入當前地圖視野涉及的區塊。網站**不部署 SQLite 或 Python**，也不要求手機下載原始 XML。批次工作可在 GitHub Actions 的暫存環境使用 SQLite 作為 ETL 中介，完成後只發布分區檔。

## 首次部署

1. 解壓 `TaipeiUnderCity_v1.8.0_scene_tools_source.zip`。確認內層 `TaipeiUnderCity` 有 `package.json`、`.github/workflows`、`public/data/index.json` 及 4,451 個 `.json.gz` 分區檔。
2. 建議使用 GitHub Desktop 將內層所有內容複製到 `parkearth/under` 儲存庫**根目錄**，提交並推送至 `main`。不要只上傳 ZIP，也不要上傳 2 GB SQLite。既有 `docs` 編譯檔可保留；以下的 GitHub Actions 發布會改用 `dist`，不讀取它們。
3. GitHub 儲存庫 **Settings → Pages → Build and deployment → Source** 改為 **GitHub Actions**，儲存。
4. 在 **Actions** 頁籤手動執行 **Publish bundled official cells (first deployment)**，等它成功並確認網站顯示「官方分區資料」。這一步使用包內已驗證資料，不需重新下載大型 XML。

如果先前已部署 1.4 版，直接更新原始碼並推送後，執行 **Refresh official data and publish PWA**；若官方更新暫時失敗，為保留已驗證資料也可執行首次部署工作流程，但這會部署包內標示的來源日期。發布工作會先檢查索引版本與每一個分區檔，缺檔時顯示原因，避免覆蓋線上版本。

## 定期更新

`Refresh official data and publish PWA` 預設每週一臺北時間 03:17 執行，也可由 Actions 手動執行。它會從臺北市資料大平臺的**官方資源下載 API**抓取九類完整 XML，在 GitHub Actions 暫存環境執行 ETL、EPSG:3826 → WGS84 轉換、埋深與欄位檢查，再產生新的 gzip 分區檔。只有必要九類都成功、輸出小於 900 MB、建置成功時，才呼叫 Pages 發布。任何一步失敗，該次不部署，線上維持前次版本。

本工作流程沒有把分區資料的更新結果回寫原始碼儲存庫；若修改程式碼，請重新執行 **Refresh official data and publish PWA** 以連同程式與最新來源一起部署。切勿在更新成功後手動執行首次部署工作流程，否則會回到包內較舊的初始資料。GitHub 可能在公開儲存庫長期沒有活動後停用排程，請定期檢查 Actions。

污水與供氣因先前分檔下載失敗，初始資料仍沒有這兩類。新版排程將重試全部污水兩檔與供氣三檔，且以九類全部成功為發布條件。任何分檔失敗時保留線上前次發行版與日期；在 Actions 尚未成功前，請勿期待初始資料出現這兩類。

## 資料時間與查詢限制

- `來源更新時間` 來自各官方資源中繼資料；每種類別另有自己的來源日期。
- `資料發布時間` 是批次檔案建立時間，**不代表管線當天更新**。
- 離線只回復該裝置先前瀏覽並保存的範圍，保留原發布時間。
- 超過 2,000 筆時前端顯示筆數上限提示，請放大地圖查看較小範圍；分區檔本身不抽樣。
- 地圖 3D 僅使用埋深與單位經確認的線形，不能用於施工定位。
- 一般地址搜尋仍需另外的地理編碼 API；內建地標和經緯度搜尋不受影響。
- 官方建物模式從臺北市都發局 2025 LOD1 I3S 服務即時串流建物幾何；需要網路與服務可用。建物與管線使用不同垂直資料基準，僅供視覺化；服務無法載入會回到原有地下 3D。建物模型不納入離線快取。

## 排錯

- Workflow 找不到原始碼：檢查 `package.json` 和 `.github` 是否位於 `under` 根目錄，而不是 `under/TaipeiUnderCity/`。
- 資料下載失敗：Actions 日誌會顯示失敗類別，線上舊版保留。等官方資源恢復後手動重跑，不要以部分分檔冒充完整資料。
- 新版仍顯示舊內容：先開無痕視窗確認 Pages 部署狀態；已安裝 PWA 的 Service Worker 可能稍後才更新。
