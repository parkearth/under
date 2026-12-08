"""Discover official download links from catalogue pages and stream files on server only.
Usage: python server/sync.py --systems manhole hydrant pole other [--export public/data]
The default imports all 9 systems, potentially >1 GB. Download each dataset's ALL parts.
"""
import argparse,json,re,urllib.request,urllib.parse,concurrent.futures,time
from pathlib import Path
from lxml import html
from etl import ingest,export_cells,FIELDS
ROOT=Path(__file__).parent

def extract_resources(doc,dataset_id):
 # Nuxt's public serialized metadata contains ALL resources, including table pagination.
 # Decode scalar references only; never execute page scripts.
 blocks=doc.xpath('//script[@id="__NUXT_DATA__"]')
 if blocks:
  flat=json.loads(blocks[0].text)
  def scalar(v):return flat[v] if isinstance(v,int) and not isinstance(v,bool) and 0<=v<len(flat) else v
  resources=[]
  for obj in flat:
   if not isinstance(obj,dict) or not {'rid','url','last_modified'}.issubset(obj):continue
   rid=scalar(obj['rid']);relative=scalar(obj['url']);modified=scalar(obj['last_modified'])
   href=urllib.parse.urljoin('https://data.taipei',relative)
   if urllib.parse.urlparse(href).hostname!='data.taipei' or ('/dataset/'+dataset_id+'/resource/') not in href:continue
   resources.append({'url':href,'updated_at':modified.replace(' ','T')+'+08:00' if modified else None,'name':scalar(obj.get('name')),'size_bytes':scalar(obj.get('size'))})
  if resources:return resources
 resources=[]
 for a in doc.xpath('//a[contains(@href,"resource.download?rid=")]'):
  href=a.get('href');rows=a.xpath('ancestor::tr[1]');txt=rows[0].text_content() if rows else '';dates=re.findall(r'20\d\d-\d\d-\d\d\s+\d\d:\d\d:\d\d',txt)
  if href not in [r['url'] for r in resources]:resources.append({'url':href,'updated_at':dates[0].replace(' ','T')+'+08:00' if dates else None,'name':a.get('title')})
 expected=re.search(r'切割為\s*(\d+)\s*個檔案',doc.text_content())
 if expected and len(resources)!=int(expected.group(1)):raise ValueError('Incomplete resource metadata; do not import only the first page')
 if not resources:raise ValueError('Official page has no download links')
 return resources

def discover(item):
 url='https://data.taipei/dataset/detail?id='+item['dataset_id']
 for attempt in range(4):
  try:
   with urllib.request.urlopen(url,timeout=60) as r:doc=html.fromstring(r.read())
   break
  except OSError:
   if attempt==3:raise
   time.sleep((5,15,30)[attempt])
 return {**item,'source_url':url,'resources':extract_resources(doc,item['dataset_id'])}

def temp_size(path):return path.stat().st_size

def load_dataset(item,rawdir):
 d=discover(item);paths=[]
 for i,resource in enumerate(d['resources']):
  path=rawdir/f"{d['system_type']}-{i+1}.xml";tmp=path.with_suffix('.part')
  for attempt in range(4):
   try:
    with urllib.request.urlopen(resource['url'],timeout=120) as response,tmp.open('wb') as output:
     total=0
     while chunk:=response.read(1024*1024):
      total+=len(chunk)
      if total>1024**3:raise ValueError('Resource exceeds 1 GiB review limit')
      output.write(chunk)
    if resource.get('size_bytes') and temp_size(tmp)!=resource['size_bytes']:raise ValueError('Downloaded size differs from official metadata')
    break
   except (OSError,ValueError):
    tmp.unlink(missing_ok=True)
    if attempt==3:raise
    time.sleep((5,15,30)[attempt])
  tmp.replace(path);paths.append(str(path))
 profile={'system_type':d['system_type'],'source_url':d['source_url'],'source_updated_at':min((r['updated_at'] for r in d['resources'] if r['updated_at']),default=None),'coordinate_dimension':3,'depth_unit':None,'depth_evidence':None,'coverage':d['name']+'：官方頁面所有下載分檔','resources':d['resources']}
 mapping=dict(FIELDS)
 if d['system_type']=='pole':mapping.update(pipe_material='材質',length='長度')
 if d['system_type']=='other':mapping.update(width='設施寬度',height='設施高度',length='設施長度')
 if d['system_type']=='manhole':mapping.update(width='蓋部寬度')
 # No implicit point depth -> line endpoint mapping. Preserve its raw field instead.
 profile['fields']=mapping
 reviewed=ROOT/f"{d['system_type']}.profile.json"
 if reviewed.exists():
  old=json.loads(reviewed.read_text())
  for k in ('depth_unit','depth_evidence','dimension_units','dimension_evidence'):
   if old.get(k):profile[k]=old[k]
 return paths,profile

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--systems',nargs='+');p.add_argument('--required',nargs='+',default=[]);p.add_argument('--db',default='data/undercity.sqlite3');p.add_argument('--raw',default='data/raw');p.add_argument('--export');a=p.parse_args();rawdir=Path(a.raw);rawdir.mkdir(parents=True,exist_ok=True)
 catalogue=json.loads((ROOT/'catalog.json').read_text());items=[i for i in catalogue if not a.systems or i['system_type'] in a.systems];reports=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  tasks={pool.submit(load_dataset,i,rawdir):i for i in items}
  for future in concurrent.futures.as_completed(tasks):
   item=tasks[future]
   try:
    paths,profile=future.result();(ROOT/f"{item['system_type']}.profile.json").write_text(json.dumps(profile,ensure_ascii=False,indent=2));r=ingest(paths,profile,a.db);reports.append(r);print(item['system_type'],r['accepted'],'accepted,',r['rejected'],'rejected',flush=True)
   except Exception as e:reports.append({'system_type':item['system_type'],'error':str(e)});print(item['system_type'],'FAILED',str(e),flush=True)
 Path('docs/sync-report.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2))
 failed={r['system_type'] for r in reports if 'error' in r}
 if failed.intersection(a.required):raise SystemExit('Required official datasets failed: '+', '.join(sorted(failed.intersection(a.required))))
 if a.export:print('Exported cells',export_cells(a.db,a.export))
