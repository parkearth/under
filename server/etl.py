"""Streaming, explicit-mapping GML importer. No geometry Z -> depth inference."""
import argparse, json, math, os, sqlite3, tempfile, hashlib
from functools import lru_cache
from datetime import datetime, timezone
from pathlib import Path
from lxml import etree
from pyproj import Transformer
GML='http://www.opengis.net/gml'
FIELDS={'id':'識別碼','start_node':'起點編號','end_node':'終點編號','pipe_material':'管線材料','width':'管徑寬度','height':'管徑高度','start_depth':'起點埋設深度','end_depth':'終點埋設深度','length':'管線長度','installation_date':'設置日期','status':'使用狀態','management_unit':'管理單位'}
NUMERIC={'width','height','diameter','start_depth','end_depth','length'}
@lru_cache(maxsize=4)
def transformer(source):return Transformer.from_crs(source,'EPSG:4326',always_xy=True)

SYSTEMS={'water','sewer','telecom','gas','common','manhole','hydrant','pole','other'}
def number(value):
 try:
  n=float(value)
  return n if math.isfinite(n) and n>=0 else None
 except (ValueError,TypeError): return None

def schema(db):
 db.executescript('''CREATE TABLE IF NOT EXISTS facilities (pk INTEGER PRIMARY KEY, uid TEXT UNIQUE, system TEXT, payload TEXT, source TEXT); CREATE VIRTUAL TABLE IF NOT EXISTS spatial USING rtree(pk,minx,maxx,miny,maxy); CREATE TABLE IF NOT EXISTS imports(source TEXT PRIMARY KEY, metadata TEXT);''')

def parse_feature(el,profile):
 raw={etree.QName(c).localname:(''.join(c.itertext()).strip() or None) for c in el if etree.QName(c).localname!='geometry'}
 mapping=profile.get('fields',FIELDS)
 p={k:raw.get(mapping.get(k,'')) for k in list(FIELDS)+['diameter']}
 for k in NUMERIC:p[k]=number(p.get(k))
 if not p['id']:raise ValueError('missing ID')
 p.update(system_type=profile['system_type'],data_source=profile['source_url'],updated_at=profile.get('source_updated_at'),depth_verified=False,depth_unit=None,dimension_unit=None,raw=raw)
 # Only a reviewed, documented profile may normalize dimensional units.
 evidence=profile.get('depth_evidence')
 if evidence and profile.get('depth_unit')=='m':
  p['depth_unit']='m';p['depth_verified']=p['start_depth'] is not None and p['end_depth'] is not None and 0<p['start_depth']<=100 and 0<p['end_depth']<=100 and raw.get('管線型態')=='0' and raw.get('作業區分')!='2'
 if profile.get('dimension_evidence'):
  unit=profile.get('dimension_units',{}).get(raw.get('尺寸單位'))
  if unit in ('m','cm','mm','inch'):
   factor={'m':1,'cm':.01,'mm':.001,'inch':.0254}[unit]
   for k in ('width','height','diameter'):
    if p[k] is not None:p[k]*=factor
   p['dimension_unit']='m'
 geom=el.find('.//{*}geometry')
 if geom is None:raise ValueError('missing geometry')
 parts=[]
 for g in geom.iter():
  tag=etree.QName(g).localname
  if tag not in ('LineString','Point'):continue
  crs=g.get('srsName') or profile.get('crs')
  if not crs:raise ValueError('CRS missing')
  if '3826' in crs:source='EPSG:3826'
  elif '4326' in crs:source='EPSG:4326'
  else:raise ValueError('unsupported CRS: '+crs)
  dim=int(g.get('srsDimension') or profile.get('coordinate_dimension',2))
  if dim not in (2,3):raise ValueError('invalid dimension')
  pos=g.find('.//{%s}posList'%GML)
  if pos is None:pos=g.find('.//{%s}pos'%GML)
  if pos is None:pos=g.find('.//{%s}coordinates'%GML)
  if pos is None or not pos.text:raise ValueError('unsupported geometry encoding')
  if pos.get('decimal','.')!='.':raise ValueError('unsupported decimal separator')
  dim=int(pos.get('srsDimension',dim));values=[float(x) for x in pos.text.replace(',',' ').split()]
  if dim not in (2,3) or len(values)%dim:raise ValueError('coordinate stride mismatch')
  transform=transformer(source)
  coords=[];z=[]
  for i in range(0,len(values),dim):
   a,b=values[i:i+2]
   if source=='EPSG:4326':
    order=profile.get('wgs84_axis_order')
    if order not in ('lonlat','latlon'):raise ValueError('WGS84 axis order requires explicit profile')
    if order=='latlon':a,b=b,a
   lng,lat=transform.transform(a,b)
   if not math.isfinite(lng+lat) or not (121.3<lng<121.8 and 24.8<lat<25.4):raise ValueError('coordinate outside Taipei validation envelope')
   coords.append([round(lng,8),round(lat,8)])
   if dim==3:z.append(values[i+2])
  if tag=='LineString' and len(coords)<2:raise ValueError('line needs two points')
  if tag=='Point' and len(coords)!=1:raise ValueError('point count invalid')
  props=dict(p)
  if z:props['raw_z']=z;props['raw_z_semantics']='unverified; never used as depth'
  parts.append({'type':'Feature','geometry':{'type':tag,'coordinates':coords if tag=='LineString' else coords[0]},'properties':props})
 if not parts:raise ValueError('no supported point or line geometry')
 for i,f in enumerate(parts):
  if len(parts)>1:
   f['properties']['id']=str(p['id'])+f':part{i+1}'
   # Start/end depth pertains to whole feature; do not apply it to each multipart segment.
   f['properties']['depth_verified']=False
 return parts

def bbox(f):
 c=f['geometry']['coordinates'];c=[c] if f['geometry']['type']=='Point' else c
 return [min(p[0] for p in c),min(p[1] for p in c),max(p[0] for p in c),max(p[1] for p in c)]

def ingest(paths,profile,dbpath):
 if profile['system_type'] not in SYSTEMS:raise ValueError('unknown system')
 Path(dbpath).parent.mkdir(parents=True,exist_ok=True)
 db=sqlite3.connect(dbpath);schema(db)
 source=profile['source_url'];accepted=0;rejected=0;examples=[];hashes=[]
 with db:
  old=db.execute('select pk from facilities where source=?',(source,)).fetchall()
  db.executemany('delete from spatial where pk=?',old);db.execute('delete from facilities where source=?',(source,))
  for path in paths:
   h=hashlib.sha256()
   with open(path,'rb') as stream:
    for chunk in iter(lambda:stream.read(1024*1024),b''):h.update(chunk)
   hashes.append({'file':Path(path).name,'sha256':h.hexdigest()})
   for _,member in etree.iterparse(str(path),events=('end',),tag='{%s}featureMember'%GML,resolve_entities=False,no_network=True,huge_tree=False):
    try:
     if len(member)!=1:raise ValueError('invalid member')
     for f in parse_feature(member[0],profile):
      p=f['properties'];uid=source+'#'+p['id'];box=bbox(f)
      row=db.execute('select pk from facilities where uid=?',(uid,)).fetchone()
      if row:raise ValueError('duplicate source ID')
      cur=db.execute('insert into facilities(uid,system,payload,source) values(?,?,?,?)',(uid,p['system_type'],json.dumps(f,ensure_ascii=False),source));db.execute('insert into spatial values(?,?,?,?,?)',(cur.lastrowid,box[0],box[2],box[1],box[3]));accepted+=1
    except (ValueError,TypeError,IndexError) as e:
     rejected+=1
     if len(examples)<10:examples.append(str(e))
    member.clear()
    while member.getprevious() is not None:del member.getparent()[0]
  if accepted==0:raise ValueError('No valid features; import rolled back')
  metadata={'imported_at':datetime.now(timezone.utc).isoformat(),'source_updated_at':profile.get('source_updated_at'),'source':source,'system_type':profile['system_type'],'accepted':accepted,'rejected':rejected,'rejection_examples':examples,'files':hashes,'depth_evidence':profile.get('depth_evidence'),'coverage':profile.get('coverage','已匯入檔案；不代表全市所有設施')}
  db.execute('insert or replace into imports values(?,?)',(source,json.dumps(metadata,ensure_ascii=False)))
 db.close();return metadata

def export_cells(dbpath,destination,area=None,max_per_cell=None):
 db=sqlite3.connect(dbpath);imports=[json.loads(r[0]) for r in db.execute('select metadata from imports')];cells={};size=.005;counts={}
 for row in db.execute('select payload from facilities'):
  f=json.loads(row[0]);b=bbox(f)
  if area and (b[2]<area[0] or b[0]>area[2] or b[3]<area[1] or b[1]>area[3]):continue
  k=f['properties']['system_type'];counts[k]=counts.get(k,0)+1
  for x in range(math.floor(b[0]/size),math.floor(b[2]/size)+1):
   for y in range(math.floor(b[1]/size),math.floor(b[3]/size)+1):cells.setdefault((x,y),[]).append(f)
 out=Path(destination);out.mkdir(parents=True,exist_ok=True);index=[]
 for old in out.glob('*_*.json'):old.unlink()
 sample_ids={}
 for (x,y),fs in cells.items():
  if max_per_cell and len(fs)>max_per_cell:
   groups={}
   for f in fs:groups.setdefault(f['properties']['system_type'],[]).append(f)
   selected=[];cursor=0
   while len(selected)<max_per_cell:
    added=False
    for group in groups.values():
     if cursor<len(group):selected.append(group[cursor]);added=True
     if len(selected)==max_per_cell:break
    if not added:break
    cursor+=1
   fs=selected
  for f in fs:sample_ids.setdefault(f['properties']['system_type'],set()).add(f['properties']['id'])
  filename=f'{x}_{y}.json';(out/filename).write_text(json.dumps({'type':'FeatureCollection','features':fs},ensure_ascii=False,separators=(',',':')))
  index.append({'file':filename,'bbox':[x*size,y*size,(x+1)*size,(y+1)*size],'count':len(fs)})
 manifest={'cells':index,'source':'臺北市資料大平臺 · 官方 XML 匯入快照','source_updated_at':min((i['source_updated_at'] for i in imports if i['source_updated_at']),default=None),'imported_at':max(i['imported_at'] for i in imports),'coverage':'已匯入類別：'+', '.join(i['system_type'] for i in imports)+'；僅代表列示的資料集' ,'imports':imports,'snapshot_bbox':area,'snapshot_counts':{k:len(v) for k,v in sample_ids.items()},'sampled':bool(max_per_cell),'max_per_cell':max_per_cell}
 if area:manifest['coverage']='示範快照範圍（非全臺北市）：'+','.join(map(str,area))+'；超出範圍需部署完整 API'
 if max_per_cell:manifest['coverage']+='；手機抽樣快照，每 0.005 度分區最多 '+str(max_per_cell)+' 筆，非完整範圍清單'
 (out/'index.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2));return len(cells)

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--xml',nargs='+',required=True);p.add_argument('--profile',required=True);p.add_argument('--db',default='data/undercity.sqlite3');p.add_argument('--export');args=p.parse_args()
 result=ingest(args.xml,json.loads(Path(args.profile).read_text()),args.db);print(json.dumps(result,ensure_ascii=False,indent=2))
 if args.export:print('Exported cells:',export_cells(args.db,args.export))
