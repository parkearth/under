"""Apply explicitly reviewed utilityex units to existing line datasets, retaining raw values.
This script only enables profiles named on the CLI and logs the evidence in each import.
"""
import argparse,json,sqlite3
from etl import number
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--systems',nargs='+',required=True);p.add_argument('--db',default='data/undercity.sqlite3');a=p.parse_args()
root=Path(__file__).parent;evidence=json.loads((root/'common.profile.json').read_text());db=sqlite3.connect(a.db,timeout=120)
for system in a.systems:
 if system not in {'common','water','telecom','gas','sewer'}:raise ValueError('Only reviewed line systems supported')
 profile_path=root/f'{system}.profile.json'
 if not profile_path.exists():continue
 profile=json.loads(profile_path.read_text())
 for k in ('depth_unit','depth_evidence','dimension_units','dimension_evidence'):profile[k]=evidence[k]
 profile_path.write_text(json.dumps(profile,ensure_ascii=False,indent=2))
 count=0
 with db:
  for pk,blob in db.execute('select pk,payload from facilities where system=?',(system,)):
   f=json.loads(blob);v=f['properties'];raw=v['raw'];start=v['start_depth'];end=v['end_depth'];v['depth_unit']='m';v['depth_verified']=f['geometry']['type']=='LineString' and isinstance(start,(int,float)) and isinstance(end,(int,float)) and 0<start<=100 and 0<end<=100 and raw.get('管線型態')=='0' and raw.get('作業區分')!='2'
   factor={'0':.001,'1':.0254,'2':.01,'3':1}.get(raw.get('尺寸單位'))
   if factor is not None:
    for key,label in [('width','管徑寬度'),('height','管徑高度')]:
     n=number(raw.get(label));v[key]=n*factor if n is not None else None
    v['dimension_unit']='m'
   db.execute('update facilities set payload=? where pk=?',(json.dumps(f,ensure_ascii=False),pk));count+=1
  r=db.execute('select metadata from imports where source=?',(profile['source_url'],)).fetchone()
  if r:
   m=json.loads(r[0]);m['depth_evidence']=profile['depth_evidence'];db.execute('update imports set metadata=? where source=?',(json.dumps(m,ensure_ascii=False),profile['source_url']))
 print(system,count,'records reviewed')
