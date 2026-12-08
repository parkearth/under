# 部署說明

## 完整版：前端 + API

將約 94.7 萬筆已匯入官方 SQLite 掛入 API、使用 Caddy HTTPS 的操作步驟，請見 `docs/FULL_STACK_DEPLOYMENT.md` 與 `compose.full.yaml`。GitHub Pages 無法執行此後端。

建議使用附帶的 compose.yaml。Nginx 會將 `/api/*` 轉送到 FastAPI，其他資源由 dist 提供。API 容器從經過 ETL 的公開分區快照重建 RTree 資料庫。若改成大型正式資料庫，設定 UNDERCITY_DB 並掛載唯讀資料檔；批次 ETL 在獨立程序中執行。

在網域前方配置有效的 TLS 憑證及 HTTPS 反向代理。保留 camera、geolocation、xr-spatial-tracking 的 Permissions-Policy。不要設定會封鎖 MapLibre worker／底圖來源的 CSP；若使用嚴格 CSP，應依實際供應商配置 worker-src、connect-src、img-src。

`.env.example` 提供前端 API 根路徑、底圖樣式與後端地理編碼環境變數。VITE_* 為公開的建置設定，不能放 API 秘密。後端服務如對外開放，增加服務層級速率限制與監控；Nominatim 內部節流只適用單一程序，不能拿多 worker 繞過供應商限流。

## 靜態版：HTTPS 主機／GitHub Pages

執行 `npm ci`、`npm run build`，發布 dist 內容即可。官方圖資由分區快照提供，不需 Python 伺服器。收藏、圖層、3D、PWA 安裝都由前端處理。一般地址搜尋需另外的 API；沒有 API 時會提示不可用，保留四個內建地標與經緯度。

若部署至 GitHub Pages 子路徑 `/under/`：

```bash
PUBLIC_BASE=/under/ npm run build
```

Windows PowerShell：

```powershell
$env:PUBLIC_BASE='/under/'
npm run build
```

將 dist 上傳到對應路徑。不要直接雙擊 index.html（file:// 無法支援模組、PWA、定位和 AR）。

## 安裝及離線驗收

1. 在 HTTPS 來源線上開啟一次，等待圖資載入和 Service Worker 就緒。
2. 使用 Android 安裝按鈕，或 iPhone Safari 的分享選單加入主畫面。
3. 關閉網路後重新進入已瀏覽範圍。應看到離線與快取取得時間，不能寫「即時」。
4. 移至未快取範圍應呈現未連線／無快取提示；不可拿其他區域資料冒充。
5. 在 iPhone Safari 與 Android Chrome 的 HTTPS 網址開啟 AR，相機授權後檢查相機疊圖、定位提示、手動方向／位移校準；缺少埋深的設施不可出現在疊圖。相機疊圖不具 WebXR 空間追蹤，也不能用於施工定位。

本次環境未實測手機相機、安裝及離線重新啟動；仍需在實機驗收。單元測試已檢查 IndexedDB 離線回退與時間保留。

預設底圖採 OpenStreetMap 標準圖磚，無需 API key。須顯示 OpenStreetMap 署名並遵守官方圖磚使用政策；若使用量增加，請改用自有或具適當授權的圖磚服務。`VITE_MAP_STYLE` 可指定另一個 MapLibre 樣式，若指定需密鑰的供應商，須自行配置該服務。

## 資料更新與發布

先在伺服器完成官方檔案下載、ETL 與品質報告；再輸出分區快照／更新資料庫，最後重建發布。不要讓手機下載完整 XML。保留官方檔案更新日期與每次匯入日期，兩者不同。若任何來源不可用，顯示其缺漏狀態；保留舊快照時必須保留舊時間。
