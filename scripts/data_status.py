from pathlib import Path
import json,sqlite3
root=Path(__file__).resolve().parent.parent
index=json.loads((root/'public/data/index.json').read_text());catalog=json.loads((root/'server/catalog.json').read_text());imports={m['system_type']:m for m in index['imports']};snapshot=index.get('snapshot_counts',{}) if index.get('sampled') else {k:m['accepted'] for k,m in imports.items()};report=json.loads((root/'docs/sync-report.json').read_text()) if (root/'docs/sync-report.json').exists() else [];errors={m['system_type']:m.get('error') for m in report if m.get('error')}
rows=['# 官方資料交付狀態','','以下筆數來自實際 ETL 與發行分區；不是推估全市設施總量。附屬設施以指定的自來水／電信系統資料集為代表，並非所有管理單位的完整集合。','','| 類別 | ETL 接受筆數 | 發行分區筆數 | 狀態 |','|---|---:|---:|---|']
for item in catalog:
 k=item['system_type'];meta=imports.get(k);item['status']='imported' if meta else 'not_imported';item['last_error']=errors.get(k)
 rows.append(f"| {item['name']} | {meta['accepted'] if meta else 0:,} | {snapshot.get(k,0):,} | {'已匯入；不代表全市完整覆蓋' if meta else (errors.get(k) or '尚未完成匯入')} |")
rows+=['','分區覆蓋：'+index['coverage'],'','## 資料來源','']
for item in catalog:rows.append(f"- [{item['name']}](https://data.taipei/dataset/detail?id={item['dataset_id']})")
rows+=['','## 深度與尺寸確認','','共同管道、自來水與電信的單位映射依官方「公共設施管線資料標準」教育訓練說明查核；其他資料集若未完成語意核對，仍保留未知單位，不推測地下位置。','', '[官方標準說明 PDF](https://service.bip.gov.tw/3dgis/HomePage/upload/download/11/加工區教育訓練簡報_竣工圖資管理模組_管線單位.PDF) 第 6–7 頁（PDF 第 7–8 頁）：尺寸代碼 0=mm、1=inch、2=cm、3=m，起終點深度為公尺；型態 0=地下、1=架空、2=附掛、3=渠道。','','資料提供者的數值及使用狀態可能包含測試、停用或歷史記錄；來源存在不代表現地真實性已驗證。管理單位保留原始代碼，不自行展開未知名稱。','','每個 imports 記錄保留來源 XML 的 SHA-256、匯入時間、接受／拒絕筆數。查閱 `public/data/index.json` 可稽核來源及更新時間。']
(root/'docs/DATA_STATUS.md').write_text('\n'.join(rows)+'\n');(root/'server/catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2))
