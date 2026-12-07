import asyncio,json,os,sqlite3,time
from pathlib import Path
from datetime import datetime,timezone
from fastapi import FastAPI,HTTPException,Query
from fastapi.middleware.cors import CORSMiddleware
import httpx
app=FastAPI(title='Taipei UnderCity API',version='1.0.0')
if os.getenv('CORS_ORIGINS'):app.add_middleware(CORSMiddleware,allow_origins=os.environ['CORS_ORIGINS'].split(','),allow_methods=['GET'])
DB=os.getenv('UNDERCITY_DB','data/undercity.sqlite3');search_lock=asyncio.Lock();last_request=0.;search_cache={}
@app.get('/api/health')
def health():return {'status':'ok','database_ready':Path(DB).exists()}
@app.get('/api/facilities')
def facilities(bbox:str=Query(...),limit:int=Query(2000,ge=1,le=5000),systems:str|None=None):
 try:
  b=[float(n) for n in bbox.split(',')]
  if len(b)!=4 or not(121.3<=b[0]<b[2]<=121.8 and 24.8<=b[1]<b[3]<=25.4):raise ValueError()
  if b[2]-b[0]>.08 or b[3]-b[1]>.08:raise HTTPException(422,'請放大地圖；最大查詢範圍為 0.08 度')
 except ValueError:raise HTTPException(422,'bbox 格式應為臺北範圍 west,south,east,north')
 if not Path(DB).exists():raise HTTPException(503,'尚未匯入官方資料')
 types=systems.split(',') if systems else []
 if types and not set(types).issubset({'water','sewer','telecom','gas','common','manhole','hydrant','pole','other'}):raise HTTPException(422,'未知圖層')
 system_sql=(' and f.system in ('+','.join('?' for _ in types)+')') if types else ''
 with sqlite3.connect(f'file:{DB}?mode=ro',uri=True) as db:
  rows=db.execute('select payload from (select f.payload, f.system, ROW_NUMBER() OVER (PARTITION BY f.system ORDER BY f.pk) as rn from facilities f join spatial s on f.pk=s.pk where s.maxx>=? and s.minx<=? and s.maxy>=? and s.miny<=?'+system_sql+') order by rn,system limit ?',tuple([b[0],b[2],b[1],b[3]]+types+[limit+1])).fetchall();meta=[json.loads(r[0]) for r in db.execute('select metadata from imports')]
 return {'type':'FeatureCollection','features':[json.loads(r[0]) for r in rows[:limit]],'truncated':len(rows)>limit,'fetched_at':datetime.now(timezone.utc).isoformat(),'source_updated_at':min((m['source_updated_at'] for m in meta if m['source_updated_at']),default=None),'source':'臺北市資料大平臺 · 後端匯入資料','coverage':'目前可視範圍；只涵蓋已匯入資料集','imports':meta}
@app.get('/api/search')
async def search(q:str=Query(...,min_length=2,max_length=120)):
 global last_request
 if q in search_cache and time.time()-search_cache[q][0]<86400:return search_cache[q][1]
 async with search_lock:
  await asyncio.sleep(max(0,1.1-(time.monotonic()-last_request)))
  try:
   async with httpx.AsyncClient(timeout=10) as client:
    last_request=time.monotonic();r=await client.get(os.getenv('GEOCODER_URL','https://nominatim.openstreetmap.org/search'),params={'q':q,'format':'jsonv2','countrycodes':'tw','bounded':1,'viewbox':'121.4,25.3,121.7,24.9','limit':5},headers={'User-Agent':os.getenv('GEOCODER_USER_AGENT','TaipeiUnderCity/1.0'),'Accept-Language':'zh-TW'});r.raise_for_status();items=r.json()
   result=[{'name':i['display_name'],'center':[float(i['lon']),float(i['lat'])]} for i in items]
  except Exception:raise HTTPException(502,'地址搜尋服務暫時無法使用')
  if len(search_cache)>1000:search_cache.clear()
  search_cache[q]=(time.time(),result);return result
