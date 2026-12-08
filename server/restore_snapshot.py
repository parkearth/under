"""Rebuild the bbox API database from shipped normalized snapshot; no raw XML needed."""
import gzip,json,sqlite3,sys
from pathlib import Path
# stdlib only, independently usable in deployment.
root=Path(sys.argv[1] if len(sys.argv)>1 else 'public/data');target=Path(sys.argv[2] if len(sys.argv)>2 else 'data/undercity.sqlite3');target.parent.mkdir(parents=True,exist_ok=True)
index=json.loads((root/'index.json').read_text());db=sqlite3.connect(target)
db.executescript('CREATE TABLE IF NOT EXISTS facilities(pk INTEGER PRIMARY KEY,uid TEXT UNIQUE,system TEXT,payload TEXT,source TEXT); CREATE VIRTUAL TABLE IF NOT EXISTS spatial USING rtree(pk,minx,maxx,miny,maxy); CREATE TABLE IF NOT EXISTS imports(source TEXT PRIMARY KEY,metadata TEXT);')
with db:
 db.execute('delete from spatial');db.execute('delete from facilities');db.execute('delete from imports')
 for cell in index['cells']:
  cell_path=root/cell['file']
  with (gzip.open(cell_path,'rt') if cell_path.suffix=='.gz' else cell_path.open()) as stream:
   features=json.load(stream)['features']
  for f in features:
   p=f['properties'];uid=p['data_source']+'#'+p['id'];existing=db.execute('select 1 from facilities where uid=?',(uid,)).fetchone()
   if existing:continue
   c=f['geometry']['coordinates'];c=[c] if f['geometry']['type']=='Point' else c
   cur=db.execute('insert into facilities(uid,system,payload,source)values(?,?,?,?)',(uid,p['system_type'],json.dumps(f,ensure_ascii=False),p['data_source']));db.execute('insert into spatial values(?,?,?,?,?)',(cur.lastrowid,min(x[0] for x in c),max(x[0] for x in c),min(x[1] for x in c),max(x[1] for x in c)))
 for meta in index['imports']:db.execute('insert into imports values(?,?)',(meta['source'],json.dumps(meta,ensure_ascii=False)))
print('Restored',db.execute('select count(*) from facilities').fetchone()[0],'facilities')
