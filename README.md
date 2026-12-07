# Taipei UnderCity 地下城市透視鏡

可操作的 React + TypeScript 手機優先 PWA。MapLibre 地圖、Three.js 地下視覺化、WebXR AR、設施卡與 IndexedDB 收藏／近期範圍快取。這是可部署的第一版，並非施工測量工具。官方資料與合成展示為兩條分離的資料路徑。

## 快速啟動

需求：Node.js 22+、Python 3.12+。在專案根目錄執行：

```bash
npm ci
pip install -r server/requirements.txt
python server/restore_snapshot.py
python -m uvicorn server.app:app --host 0.0.0.0 --port 8000
```

另開終端：

```bash
npm run dev
```

開啟 Vite 終端顯示的網址。開發模式沒有啟用 Service Worker；要測試安裝和離線：

```bash
npm run build
npm run preview
```

`preview` 為靜態發行版；讀取內附的分區官方快照，地址 API 必須另外設定同源反向代理或 `VITE_API_BASE`。可用四個地標與「經度,緯度」搜尋。

完整前後端容器部署：

```bash
docker compose up --build -d
```

開啟 http://localhost:8080 。手機透過網路使用時需在前方配置 HTTPS 憑證；攝影機、WebXR、定位、PWA 安裝需要安全來源。Docker 設定已提供，但此交付環境未實際執行 Docker。

## 操作

- 預設顯示**官方快照**；底部列出來源更新時間，絕不標示即時。
- 拖曳／雙指操作地圖，右側可切換圖層、開啟設施清單、定位與縮放。
- 點擊線段、點位或「附近設施清單」查看資訊。缺少的值顯示「未提供」。
- 「地下 3D」以起終點埋深沿線長比例內插，旋轉／縮放／俯視；滑桿控制可見深度，可啟用垂直切割。
- 「單一管線 3D 檢視」隔離選取設施。切回多管線可恢復全部已啟用圖層。
- 「切換展示」顯示 15 筆明確標識的合成線段，與真實管線完全分開。展示的深度只屬於合成場景。
- 「我的收藏」儲存**目前地圖中心**於本機，不會上傳位置。
- iOS：Safari 分享 → 加入主畫面。Android：瀏覽器安裝應用程式。平台支援程度由瀏覽器決定。

## 官方資料與完整性

本版下載／匯入狀態及筆數見 `docs/DATA_STATUS.md`、`public/data/index.json` 的 `imports`。每筆保留官方來源 URL、原始欄位、來源檔案更新時間。目錄列出的類別不代表所有資料均已完整取得；來源分檔失敗或不完整會明確記錄。

線上與原始碼內附的是信義／市政府周邊抽樣快照（每約 500 m 分區最多 250 筆；經度 121.545–121.585、緯度 25.020–25.055），**不是全市完整覆蓋**。另行提供的資料庫包含本次成功匯入資料集的全域記錄；若使用該資料庫，可查詢快照範圍外的已匯入設施。

內附 JSON 由後端串流解析官方 XML 再轉換為 WGS84。原始大型 XML 不包含於發行包，手機不會下載原始 XML。後端 SQLite RTree 依 bbox 查詢，限制範圍與最多 2,000 筆（可設至 5,000）；靜態版按分區讀取，同樣最多顯示 2,000 筆並提示截斷。手機 3D 至多呈現前 250 筆可用線形。

底圖預設 CARTO/OSM，需網路與遵循供應商條款；正式公開服務請設定自己的獲授權底圖樣式。地址查詢後端使用 Nominatim，單進程節流及短期快取，不進行鍵入自動搜尋。正式高流量服務應設定自有地理編碼服務及聯絡 User-Agent。

## 資料模型與坐標

GeoJSON Feature 的 `geometry` 為 WGS84 Point 或 LineString，`properties` 包含：

`id, system_type, start_node, end_node, pipe_material, diameter, width, height, start_depth, end_depth, length, installation_date, status, management_unit, data_source, updated_at`。

擴充欄位：`raw`、`raw_z`、`raw_z_semantics`、`depth_unit`、`depth_verified`、`dimension_unit`、`demo`。

- `pyproj.Transformer(..., always_xy=True)` 執行 EPSG:3826 → EPSG:4326。
- 支援 GML posList、pos 與官方 Point coordinates。WGS84 GML 必須在 profile 明確指定 lonlat／latlon 軸序，未確認不匯入。
- 不把幾何第三維當成埋深；只保留在 raw_z。
- 未映射欄位保持 null；管徑寬度不直接當作圓管直徑。
- 依已查核的標準，尺寸代碼可轉公尺；原值保留在 raw。未確認的資料集保持原值與未知單位。
- 埋深單位有官方標準證據、起終點深度皆大於 0 且 ≤100、管線型態為地下 0、作業區分非刪除，才可標示為可用 3D 深度。0 可能為未知／非地下，保守不定位。100 m 是品質檢查上限，不是替代值。
- `depth_verified` 只表示**欄位語意與單位通過規則檢查**，不代表現地測量正確或施工精度。原始測繪狀態仍需向主管機關確認。

## 3D / AR 的範圍

3D 採局部相對地表基準，不含實測地形模型；道路與地面是示意平面，垂直放大 ×8，管徑是辨識符號。中間折點深度沿線長內插，不能視為逐點實測。深度尺規是圖例，不是可用於量測的空間工具。

AR 採 WebXR `immersive-ar`，由瀏覽器啟用攝影機。真實圖資以 GPS 初始化局部座標位置，啟動時需朝北；進入後可手動調整方向、前後／左右偏移及手機距地表高度。顯示 GPS 誤差，超出已載入圖資中心 1.5 km 則回退地圖流程。這是近似定位的實景疊圖，沒有視覺地標錨定、地形高程或施工精度保證；地表基準由使用者設定。AR 的埋深倍率為 ×1，管徑仍為辨識符號。合成展示模式則使用縮尺模型。裝置不支援或權限遭拒自動回退 3D。iOS 的 WebXR 支援不一，應以回退 3D 為基準。尚未進行實機攝影機與現地 AR 驗收。

## 匯入與更新

```bash
# 使用內附的共同管道下載設定
python server/download.py --profile server/common.profile.json --out data/raw/common.xml
python server/etl.py --xml data/raw/common.xml --profile server/common.profile.json --export public/data

# 從官方目錄探索所有分檔，下載後一次匯入。
# 大型系統可能合計超過 1 GB；請在伺服器上執行。
python server/sync.py --systems water sewer telecom gas --export public/data
```

`sync.py` 完整下載所選資料集的所有分檔才取代既有匯入；任一分檔失敗保留舊資料。`etl.py` 若零筆有效會交易回滾。原始值無法解析會列入 rejection report。更新後執行 `npm run build` 並重新部署。未建立無人值守更新排程，資料不會自動宣稱已更新。

如需新增資料集，從 `server/catalog.json` 及 profile 開始。只映射已確認的欄位；深度／尺寸規格必須附 `depth_evidence`／`dimension_evidence`。官方欄位改版時應先檢視樣本與測試，不能猜測。

## 離線

Service Worker 預快取編譯後 HTML/JS/CSS/圖示。IndexedDB 保留最近最多 24 個地圖查詢範圍與收藏，資料有原始取得時間；斷線時只有已成功儲存的同範圍資料能回復。底圖、外部字型、未瀏覽範圍與地址服務不保證離線可用。瀏覽器可能因容量政策清除資料，請勿當成永久存檔。離線狀態顯示「快取取得」時間。

## 專案結構

- `src/model.ts`：統一型別、安全規則、合成資料。
- `src/api.ts`：API／分區快照與 IndexedDB。
- `src/components/CityMap.tsx`：MapLibre 圖層與選取。
- `src/components/Underground.tsx`：Three.js、剖面、WebXR。
- `src/App.tsx`、`src/style.css`：手機優先操作介面。
- `server/`：FastAPI、ETL、來源 profile、下載／更新與快照還原。
- `public/data/`：官方分區快照，`dist/` 為編譯輸出。
- `docs/DEPLOYMENT.md`：HTTPS、反向代理、GitHub Pages 說明。
- `docs/VALIDATION.md`：已執行檢查與尚未驗收範圍。

## 驗證指令

```bash
npm test
python -m pytest server -q
npm run build
```

建置會產生 `public/release/TaipeiUnderCity_v1.0.0_source.zip` 並隨 `dist/release/` 發行，內含完整原始碼與資料快照，不含密鑰、node_modules、原始大型 XML 或服務帳號。
