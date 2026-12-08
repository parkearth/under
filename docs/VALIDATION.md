# 驗證紀錄

## 已通過

- TypeScript 嚴格編譯與 Vite 正式建置，生成 manifest、Service Worker 與分離的 3D 引擎資源。
- Vitest 7 項：未確認深度、未知單位、缺少端點、NaN／負值防護、合成標籤、IndexedDB 離線原時間保留、未快取區域拒絕回傳、最近使用範圍淘汰、收藏新增與刪除（部分條件在同一測試中）。
- pytest 13 項：EPSG:3826 控制點、第三維不推估埋深、欄位缺漏、無效數值、不支援 CRS、匯入失敗交易回滾、WGS84 軸序確認、官方 Point coordinates、架空與零深度排除、英吋換算且不推估直徑、API bbox／空資料／未連線、分頁資源完整擷取、分檔不足拒絕匯入。
- v1.0.0 雲端瀏覽器實際操作：官方快照載入、九類圖層及各別筆數、全部關閉後空資料畫面、IndexedDB 收藏成功、無 WebGL 時顯示真實坐標的簡化設施圖、設施清單開啟官方資訊卡。
- v1.2.0：新版 3D 半透明地面圖磚與地表投影通過 TypeScript 建置；SQLite 驗證腳本在官方資料庫確認 946,737 筆及七類。完整版容器設定要求掛載該資料庫，否則拒絕啟動。
- v1.3.0：Railway 單一服務版以本地 FastAPI TestClient 驗證首頁、PWA manifest、API health 與完整資料庫 bbox 查詢均回覆 200；啟動腳本與靜態服務通過 Python 語法檢查。遠端容器及資料庫上傳流程待實際平台驗收。
- v1.4.0：七類已匯入的官方資料輸出 4,451 個 gzip 分區，共 946,737 筆；逐檔解壓並核對每檔記錄數。Vitest 共 8 項，包含分區讀取、跨區重複去除與發布時間保留；GitHub Pages 專用環境變數下 TypeScript／Vite／Service Worker 建置成功。定期更新工作需在 GitHub Actions 與官方下載服務實際執行驗收；本地未重抓整批 XML。
- v1.5.0：新增官方 2025 LOD1 I3S 建物模式，與已確認埋深的管線同場串流；TypeScript／Vite 建置和現有測試通過。外部 SceneServer、ArcGIS CDN、地表高程與手機 WebGL 需在公開 HTTPS 網站及實機進一步驗收。
- 官方法規／資料說明查核：資料源為臺北市資料大平臺；單位說明參考經濟部官方管線標準教育訓練資料第 6–7 頁（PDF 頁碼 7–8）。

## 驗證限制

雲端瀏覽器回報無法建立 WebGL context，故不能宣稱已驗收 MapLibre／Three.js 的 GPU 實際畫面、新地面圖磚、手機效能或觸控。WebXR 相機、真實手機 AR、Android/iOS 加入主畫面、實際斷網後重新啟動仍需在 HTTPS 裝置環境測試。已實作 fallback 與錯誤提示，沒有使用截圖冒充實際畫面。

Docker 組合與公開流量負載尚未執行。靜態網站版沒有 Python 地址 API，一般地址搜尋會顯示未連線，已知地標與經緯度仍可使用。公開使用前需確認底圖／地址服務用量與執行實機驗收。
