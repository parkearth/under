# Taipei UnderCity 完整前後端部署

本文件適用於 `TaipeiUnderCity_v1.3.0_railway_source.zip` 與先前交付的 `TaipeiUnderCity_v1.0.0_official_database.zip`。如果沒有 Linux 伺服器，請改看 `docs/RAILWAY_DEPLOYMENT.md`。前者是網站、API 與容器設定；後者是已匯入的官方 SQLite。兩個檔案都需要。**不要將 2 GB 資料庫上傳 GitHub。**

GitHub Pages 只能提供靜態網站，不能執行 Python API 或 SQLite 查詢。若希望地圖、3D、地址搜尋、收藏、PWA 與已匯入範圍的 API 在同一 HTTPS 網址運作，請在有網域的 Linux 伺服器部署以下容器。原 `https://parkearth.github.io/under/` 可以保留為靜態展示入口，但完整服務將使用你設定的新網域；若要沿用對外入口，可在 GitHub Pages 加上指向新網址的導覽連結。

## 1. 準備伺服器與網域

準備具備 Docker Engine、Docker Compose plugin 的 Linux VPS，以及你可管理 DNS 的網域，例如 `undercity.example.org`。預留至少 10 GB 可用磁碟空間：SQLite 解壓後約 2 GB，建置與更新還需要額外空間。將網域 A 記錄指向伺服器公網 IP，允許 TCP 80 與 443 連入。Caddy 會為該網域取得並更新 HTTPS 憑證。正式上線前確認該伺服器與網域符合機關資訊安全及公開資料發布規範。

## 2. 上傳兩個 ZIP

在 Windows PowerShell 中，於存放 ZIP 的資料夾執行（替換使用者與 IP）：

```powershell
scp .\TaipeiUnderCity_v1.3.0_railway_source.zip user@SERVER_IP:~/
scp .\TaipeiUnderCity_v1.0.0_official_database.zip user@SERVER_IP:~/
ssh user@SERVER_IP
```

在伺服器執行：

```bash
mkdir -p ~/taipei-undercity
unzip -q ~/TaipeiUnderCity_v1.3.0_railway_source.zip -d ~/taipei-undercity
cd ~/taipei-undercity/TaipeiUnderCity
unzip -q ~/TaipeiUnderCity_v1.0.0_official_database.zip -d .
UNDERCITY_DB=data/undercity.sqlite3 python3 server/verify_full_db.py
cp .env.full.example .env
```

此時 `data/undercity.sqlite3` 必須存在。驗證腳本應回報約 946,737 筆、七類資料；如果只有抽樣快照，腳本會拒絕啟動正式版。`.env` 不要提交 GitHub。

編輯 `.env`：將 `SITE_DOMAIN` 改成你的真實網域；將 `GEOCODER_USER_AGENT` 的聯絡方式改成有效的管理信箱。地址搜尋由後端代查 OpenStreetMap Nominatim，受外部服務政策與連線狀態影響。大量正式流量應換用適當授權的地理編碼服務。

## 3. 啟動及驗證

```bash
docker compose -f compose.full.yaml up -d --build
docker compose -f compose.full.yaml ps
docker compose -f compose.full.yaml logs --tail=80 api caddy
curl -fsS https://undercity.example.org/api/health
curl -fsS 'https://undercity.example.org/api/facilities?bbox=121.56,25.035,121.565,25.04&limit=2'
```

將命令中的網域換成 `.env` 的值。`health` 應回覆 `database_ready: true`；第二個 API 應有 `FeatureCollection`。瀏覽器開啟 `https://你的網域/`，移動地圖、開啟附近設施與 3D，確認資料來源標示為「後端匯入資料」且範圍可超出原本的信義區抽樣框。iPhone Safari 測試相機權限、定位與手動校準。PWA 需在 HTTPS 下安裝。

此部署會將 SQLite **唯讀掛入 API 容器**；API 不會從抽樣 JSON 重建它。3D 地面採 OSM 圖磚配準，彩色光影是管線平面投影，只有深度已確認的線形會進入地下模型。視覺化並非施工定位。

## 4. 資料覆蓋及維護

這份 SQLite 有 946,737 筆、七類已匯入資料。污水及供氣尚未匯入；官方下載先前回傳 HTTP 503，不能宣稱九類齊全。其他已匯入類別也不等於管理機關全部設施。每次 API 查詢最多 2,000 筆（可指定至 5,000），查詢過大時應放大地圖，截斷會有標示。資料不會自動更新，`docs/DATA_STATUS.md` 記載各類狀態。

若要重試污水、供氣，先確認官方下載可用、預留足夠空間，停止 API 並在資料庫副本執行 ETL；成功檢查報告後才替換正式檔案：

```bash
docker compose -f compose.full.yaml stop api
cp data/undercity.sqlite3 data/undercity.next.sqlite3
docker compose -f compose.full.yaml --profile maintenance run --rm etl python server/sync.py --systems sewer gas --db /app/data/undercity.next.sqlite3
cat docs/sync-report.json
python3 -c "import sqlite3; c=sqlite3.connect('file:data/undercity.next.sqlite3?mode=ro',uri=True); print(c.execute('select system,count(*) from facilities group by system').fetchall())"
```

`sync.py` 會記錄每個資料集的下載或匯入錯誤；即使命令結束，仍須檢查 `sync-report.json` 與筆數。確認資料正確後，保留舊資料庫備份，再替換正式檔案：

```bash
mv data/undercity.sqlite3 data/undercity.backup.sqlite3
mv data/undercity.next.sqlite3 data/undercity.sqlite3
docker compose -f compose.full.yaml up -d api
curl -fsS https://undercity.example.org/api/health
```

若下載失敗，刪除副本並執行 `docker compose -f compose.full.yaml up -d api`，保留原資料。資料更新涉及官方欄位及埋深語意核對，不能自動填補缺漏或把第三維當埋深。

## 5. 更新網站程式

新版本原始碼解壓後，在伺服器以同一 `compose.full.yaml` 重新建置；`data/undercity.sqlite3` 是獨立掛載檔，不在程式 ZIP 內。請先備份 `.env` 與資料庫。容器重新建置後以 `curl /api/health`、資料查詢及手機畫面驗收。GitHub Pages 的 `/docs` 上傳與這個完整服務是兩種不同部署方式。
