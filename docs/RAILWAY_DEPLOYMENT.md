# 無自備伺服器／網域：Railway 完整部署

這個方案將 React PWA、FastAPI 及完整已匯入 SQLite 放在**同一個 Railway HTTPS 網址**。你不用安裝 Docker、租 Linux VPS 或設定 DNS；Railway 會遠端建置根目錄的 `Dockerfile`。原來的 `parkearth.github.io/under/` 仍是靜態抽樣版，新網址是 `*.up.railway.app`。請不要把 SQLite 或官方資料庫 ZIP 推到公開 GitHub 儲存庫。

## 費用與準備

官方 SQLite 解壓後約 2.07 GB，Railway Free／Trial 的磁碟容量不足；請選至少可提供 3 GB 持久磁碟的付費方案。Railway 公開的 Hobby 上限為 5 GB，方案與運算、儲存、流量用量會產生費用，先在平台確認當下價格與預算。準備以下兩個檔案：

- `TaipeiUnderCity_v1.3.0_railway_source.zip`：網站、API 與部署設定。
- `TaipeiUnderCity_v1.0.0_official_database.zip`：已匯入約 94.7 萬筆的 SQLite；壓縮檔約 121 MB。

你的 Windows 電腦需有 Node.js（用來安裝 Railway CLI）和可開啟 ZIP 的程式。**無須在本機執行 Docker 或 Python。**

## 1. 建立 Railway 專案

1. 解壓原始碼 ZIP。進入裡面的 `TaipeiUnderCity` 資料夾；應直接看見 `Dockerfile`、`package.json`、`server`。
2. 在該資料夾開啟 PowerShell，依序執行：

```powershell
npm install -g @railway/cli
railway up
```

3. CLI 會引導登入／建立 Railway 帳號，選擇建立新專案及服務。Railway 會遠端讀取 `Dockerfile` 建置。第一次部署沒有完整 SQLite 時，網站可能先顯示抽樣快照；`/api/health` 的 `database_ready` 會是 `false`。

## 2. 加入持久磁碟並上傳資料庫

1. 到 Railway 專案畫面，選取該服務，新增 **Volume**，掛載路徑填 `/app/data`，容量選至少 3 GB（建議 5 GB，以預留資料解壓與更新空間）。確認已連到網站服務。
2. 在 PowerShell（仍於原始碼資料夾）執行以下命令，將本機路徑換成實際下載位置：

```powershell
railway volume files upload "C:\Users\你的帳號\Downloads\TaipeiUnderCity_v1.0.0_official_database.zip" /TaipeiUnderCity_v1.0.0_official_database.zip
railway volume files list /
railway redeploy
```

ZIP 上傳到持久磁碟後，啟動程式會串流解壓至 `/app/data/undercity.sqlite3`，先驗證筆數，再提供 API。首次解壓約 2 GB，需等待部署日誌顯示 `Mounted database verified: 946737 facilities`。檔案在 Volume 中，不會因一般重新部署消失。若上傳途中失敗，請在 Railway 的 Volume 檔案管理畫面確認是否有完整 ZIP，再重試，不要把資料庫放在公開程式碼中。

## 3. 啟用網址與驗收

到服務的 **Settings → Networking → Public Networking → Generate Domain**，Railway 會給你一個 `*.up.railway.app` 的 HTTPS 網址。在 Variables 設 `GEOCODER_USER_AGENT`，使用有效聯絡信箱，例如 `TaipeiUnderCity/1.3 (contact: your-email@example.org)`，再重新部署。

先開啟：

```text
https://你的網域.up.railway.app/api/health
```

應回覆 `database_ready: true`。再開網站首頁，移動至原抽樣範圍外，設施卡的來源應標示後端匯入資料；確認地圖、3D、附近設施、地址搜尋、收藏及手機相機疊圖。地址搜尋倚賴外部 Nominatim，若該服務無法連線，地標與經緯度搜尋仍可使用。已安裝舊 GitHub Pages PWA 的手機，需另行開啟新網址並重新加入主畫面。

## 資料限制

這份資料庫目前只有七類已匯入；污水與供氣的官方下載先前未成功。即使完成此部署，也不能宣稱九類資料都已齊全。3D 只顯示埋深及單位已確認的線形；AR 疊圖不具施工定位精度。資料不會自行更新，後續 ETL 須另行執行並驗證完整分檔。

## 發生問題時

- 建置找不到 `Dockerfile`：確認 PowerShell 位置是解壓後的 `TaipeiUnderCity` 內層，而非 ZIP 或外層資料夾。
- `/api/health` 是 `false`：確認 Volume 路徑為 `/app/data`、ZIP 在該 Volume 根目錄且檔名完全一致，然後重新部署。
- 日誌回報筆數不足：服務不會以抽樣 SQLite 冒充完整資料；檢查是否上傳了官方資料庫 ZIP。
- 網站還顯示舊資料：確認你開啟的是 Railway 新網址，並在無痕視窗驗證，以排除舊 Service Worker 快取。

Railway 官方操作文件：[CLI 部署](https://docs.railway.com/cli/up)、[Volume 檔案上傳](https://docs.railway.com/cli/volume)、[產生網域](https://docs.railway.com/networking/domains/working-with-domains)、[方案容量](https://docs.railway.com/pricing/plans)。
