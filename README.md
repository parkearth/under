# Taipei UnderCity 地下城市透視鏡

可操作的 React + TypeScript 手機優先 PWA。MapLibre 地圖、Three.js 地下視覺化、相機疊圖與可用裝置上的 WebXR、設施卡與 IndexedDB 收藏／近期範圍快取。圖資視覺化並非施工測量工具。官方資料與合成展示為兩條分離的資料路徑。

## 快速啟動

不使用長期運作伺服器或資料庫、保留 `parkearth.github.io/under/` 時，請看 `docs/STATIC_PAGES_DEPLOYMENT.md`。此方案用 GitHub Actions 批次更新官方 XML，網站只發布全市壓縮分區資料。若需要 Python API 與一般地址服務，可另看 `docs/RAILWAY_DEPLOYMENT.md`。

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
- 「地下 3D」以起終點埋深沿線長比例內插，旋轉／縮放／俯視；地面可見具座標對應的 OSM 半透明圖磚及管線平面光影，可調底圖透明度。滑桿控制可見深度，可啟用垂直切割。
- 地下 3D 控制預設收成左下圓形按鈕，點選展開深度、地表透明度與建物圖層選項。
- 「官方 3D 建物」會串流臺北市都市發展局 2025 年 LOD1 全市建物白模（I3S），與通過埋深檢查的管線同場顯示；可在深度面板關閉，並使用原有的 Three.js 地下剖面。建物服務或 3D 引擎無法載入時自動回到原有 3D。剖面切割使用原有 3D 模式。
- 地下 3D 依目前視角最多顯示五種管線類別的同色引線標籤；標籤連到地面投影位置，旋轉／縮放時會更新。可點管線查看實際設施欄位。
- 「單一管線 3D 檢視」隔離選取設施。切回多管線可恢復全部已啟用圖層。
- 「切換展示」顯示 15 筆明確標識的合成線段，與真實管線完全分開。展示的深度只屬於合成場景。
- 「我的收藏」儲存**目前地圖中心**於本機，不會上傳位置。
- iOS：Safari 分享 → 加入主畫面。Android：瀏覽器安裝應用程式。平台支援程度由瀏覽器決定。

## 官方資料與完整性

完整前後端及已匯入 SQLite 的 HTTPS 部署步驟見 `docs/FULL_STACK_DEPLOYMENT.md`；GitHub Pages 靜態版沒有 Python API。

本版下載／匯入狀態及筆數見 `docs/DATA_STATUS.md`、`public/data/index.json` 的 `imports`。批次 ETL 資料庫保留原始欄位；發行分區保留統一模型、官方來源 URL 與來源檔案更新時間，去除體積龐大的原始欄位。目錄列出的類別不代表所有資料均已完整取得；來源分檔失敗或不完整會明確記錄。

v1.4.0 原始碼內附七類已成功匯入的官方資料，共 946,737 筆、4,451 個分區檔，涵蓋這些資料集的全市記錄，並非僅信義區抽樣。污水、供氣尚未完成完整匯入；亦不能宣稱涵蓋所有管理機關。公開網站需完成 GitHub Actions 首次部署後才會顯示此版。

內附 gzip JSON 由後端串流解析官方 XML 再轉換為 WGS84。原始大型 XML 不包含於發行包，手機只下載眼前分區。後端 SQLite RTree 依 bbox 查詢，限制範圍與最多 2,000 筆（可設至 5,000）；靜態版按分區讀取，同樣最多顯示 2,000 筆並提示截斷。手機 3D 至多呈現前 250 筆可用線形。

底圖預設 OpenStreetMap 標準圖磚，不需要 API key；需網路、署名並遵循 OSMF 圖磚使用政策。較大量的公開服務請使用自有或獲授權圖磚樣式。地址查詢後端使用 Nominatim，單進程節流及短期快取，不進行鍵入自動搜尋。正式高流量服務應設定自有地理編碼服務及聯絡 User-Agent。

## 資料模型與坐標

GeoJSON Feature 的 `geometry` 為 WGS84 Point 或 LineString，`properties` 包含：

`id, system_type, start_node, end_node, pipe_material, diameter, width, height, start_depth, end_depth, length, installation_date, status, management_unit, data_source, updated_at`。

擴充欄位：`raw_z`、`raw_z_semantics`、`depth_unit`、`depth_verified`、`dimension_unit`、`demo`；ETL 資料庫另保留 `raw` 原始欄位供稽核，公開分區檔不包含它。

- `pyproj.Transformer(..., always_xy=True)` 執行 EPSG:3826 → EPSG:4326。
- 支援 GML posList、pos 與官方 Point coordinates。WGS84 GML 必須在 profile 明確指定 lonlat／latlon 軸序，未確認不匯入。
- 不把幾何第三維當成埋深；只保留在 raw_z。
- 未映射欄位保持 null；管徑寬度不直接當作圓管直徑。
- 依已查核的標準，尺寸代碼可轉公尺；原值保留在 raw。未確認的資料集保持原值與未知單位。
- 埋深單位有官方標準證據、起終點深度皆大於 0 且 ≤100、管線型態為地下 0、作業區分非刪除，才可標示為可用 3D 深度。0 可能為未知／非地下，保守不定位。100 m 是品質檢查上限，不是替代值。
- `depth_verified` 只表示**欄位語意與單位通過規則檢查**，不代表現地測量正確或施工精度。原始測繪狀態仍需向主管機關確認。

## 3D / AR 的範圍

地下 3D 可手動點選右上「載入此範圍」，也會在場景移動結束後重讀視野附近分區；手機渲染額度按可用線形系統輪流分配。圖層面板提供單一類別聚焦。街道剖面展示與剖面線相交的已確認埋深管線；官方建物白模仍在上方場景參照，剖面不捏造建物地下室或實測地表高程。設施資訊卡提供欄位完整度 A/B/C、缺漏明細及官方來源連結；完整度不是測量精度。

3D 採局部相對地表基準，不含實測地形模型；地面圖磚依 WGS84 座標配準於水平面，**不代表實測道路高程**。彩色光影表示可用管線的平面投影，並非地面設施。垂直放大 ×8，管徑是辨識符號；中間折點深度沿線長內插，不能視為逐點實測。深度尺規是圖例，不是可用於量測的空間工具。

官方建物模式透過 ArcGIS Maps SDK 串接[臺北市都市發展局 2025 年 LOD1 I3S 服務](https://historygis.udd.gov.taipei/arcgis/rest/services/Hosted/LOD1_2025/SceneServer)。不使用需要 API 金鑰的高程服務；地表為平面示意，建物模型與管線沒有實測垂直高程配準。管線使用相對地表深度及 ×8 視覺放大，**不能據此判讀建物基礎、地下室與管線的實際間距或衝突**。此模式需要網路、外部 3D 引擎與官方服務可連線；服務中斷會退回原有模式，不會顯示虛構建物。離線不快取建物模型。

AR 入口在 iPhone 與 Android 提供感測器相機透視：使用者允許攝影機、方向感測及定位後，依 GPS 與手機朝向／傾角將已確認埋深的線形投影到攝影畫面。iPhone Safari 需由點擊「開啟相機並授權感測器」觸發動作與方向權限；沒有絕對方向資訊時不畫固定俯視線，並提示切換地下 3D。GPS 使用 watchPosition 隨位置更新；附近資料範圍之外會重新載入分區。可手動校準方向、傾角、左右／前後位移、鏡頭視角與手機高度；亦可選擇 2 公里內參考地標，點選相機畫面中實際看到的地標輔助修正方向與傾角。這種疊圖沒有視覺空間錨定、實測地形高程或施工精度。瀏覽器若回報支援 WebXR `immersive-ar`，仍可切換空間追蹤模式。尚未進行 iPhone 現地 AR 驗收。

相機 AR 的控制面板收在左下圓形按鈕。開啟相機後自動要求 GPS，並另外查詢手機位置周邊的已選圖層分區，再優先投影最近的可用線形；沒有埋深合格資料時會顯示實際數量與原因。畫面右下有數位縮放 +/-，也可雙指縮放，透視投影會依鏡頭縮放調整；此縮放不是硬體鏡頭光學變焦。離線僅能回復先前快取的相同查詢範圍。

## 匯入與更新

```bash
# 使用內附的共同管道下載設定
python server/download.py --profile server/common.profile.json --out data/raw/common.xml
python server/etl.py --xml data/raw/common.xml --profile server/common.profile.json --export public/data

# 從官方目錄探索所有分檔，下載後一次匯入。
# 大型系統可能合計超過 1 GB；需在有足夠暫存空間的環境執行。
python server/sync.py --systems water sewer telecom gas common manhole hydrant pole other --required water sewer telecom gas common manhole hydrant pole other --db data/undercity.sqlite3
python server/export_static.py --db data/undercity.sqlite3 --out public/data
```

`sync.py` 完整下載所選資料集的所有分檔才取代既有匯入；必要類別失敗就以非零狀態結束。`etl.py` 若零筆有效會交易回滾。原始值無法解析會列入 rejection report。GitHub Actions 每週執行更新，只有全部必要資料和建置成功才發布；失敗維持上次線上版本與其日期。設定步驟見 `docs/STATIC_PAGES_DEPLOYMENT.md`。

如需新增資料集，從 `server/catalog.json` 及 profile 開始。只映射已確認的欄位；深度／尺寸規格必須附 `depth_evidence`／`dimension_evidence`。官方欄位改版時應先檢視樣本與測試，不能猜測。

## 離線

Service Worker 預快取編譯後 HTML/JS/CSS/圖示。IndexedDB 保留最近最多 24 個地圖查詢範圍與收藏，資料有原始發布時間；斷線時只有已成功儲存的同範圍資料能回復。底圖、外部字型、未瀏覽範圍與地址服務不保證離線可用。瀏覽器可能因容量政策清除資料，請勿當成永久存檔。離線狀態顯示「快取版本發布」時間。

## 專案結構

- `src/model.ts`：統一型別、安全規則、合成資料。
- `src/api.ts`：API／分區快照與 IndexedDB。
- `src/components/CityMap.tsx`：MapLibre 圖層與選取。
- `src/components/CameraAR.tsx`：iPhone／Android 相機疊圖、地標輔助與手動校準。
- `src/arProjection.ts`：以 GPS、裝置方向、俯仰角及埋深計算透視投影。
- `src/components/Underground.tsx`：Three.js、剖面、WebXR。
- `src/components/CrossSection.tsx`、`src/sceneData.ts`、`src/quality.ts`：剖面交點、均衡場景管線與資料完整度。
- `src/components/OfficialBuildings.tsx`：官方 I3S 建物場景與管線套疊。
- `src/App.tsx`、`src/style.css`：手機優先操作介面。
- `server/`：FastAPI、ETL、來源 profile、下載／更新與快照還原。
- `public/data/`：官方壓縮分區檔，`server/export_static.py` 產生；`dist/` 為編譯輸出。
- `docs/DEPLOYMENT.md`：HTTPS、反向代理、GitHub Pages 說明。
- `docs/VALIDATION.md`：已執行檢查與尚未驗收範圍。

## 驗證指令

```bash
npm test
python -m pytest server -q
npm run build
```

一般本地建置會產生 `public/release/TaipeiUnderCity_v1.8.0_scene_tools_source.zip`；GitHub Actions 設定 `SKIP_SOURCE_PACKAGE=1`，不在公開網站重複打包原始碼。原始碼包內含完整分區檔，不含密鑰、node_modules、原始大型 XML、SQLite 或服務帳號。
