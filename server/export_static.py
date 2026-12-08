"""Stream normalized facilities into small, gzip-compressed map cells.

The SQLite input is temporary ETL storage; only the cells are published.
"""
import argparse
import gzip
import json
import math
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

SIZE = .002

def export(database: Path, destination: Path, maximum_bytes: int = 900_000_000):
    source = sqlite3.connect(f'file:{database}?mode=ro', uri=True)
    imported = [json.loads(row[0]) for row in source.execute('select metadata from imports')]
    if not imported:
        raise ValueError('No official imports; refusing empty deployment')
    expected = sum(m['accepted'] for m in imported)
    actual = source.execute('select count(*) from facilities').fetchone()[0]
    indexed = source.execute('select count(*) from spatial').fetchone()[0]
    if not actual or actual != expected or indexed != actual:
        raise ValueError(f'Incomplete ETL database: imports={expected}, facilities={actual}, spatial={indexed}')
    output = destination.with_name(destination.name + '.next')
    output.mkdir(parents=True, exist_ok=True)
    for old in output.iterdir():
        if old.is_file(): old.unlink()

    # This index is local to the ETL run; it is never copied into the website.
    refs = sqlite3.connect(':memory:')
    refs.execute('create table tile (x integer, y integer, pk integer)')
    batch = []
    for pk, west, east, south, north in source.execute('select pk,minx,maxx,miny,maxy from spatial'):
        for x in range(math.floor(west / SIZE), math.floor((east - 1e-9) / SIZE) + 1):
            for y in range(math.floor(south / SIZE), math.floor((north - 1e-9) / SIZE) + 1):
                batch.append((x, y, pk))
        if len(batch) >= 10000:
            refs.executemany('insert into tile values (?,?,?)', batch); batch.clear()
    if batch: refs.executemany('insert into tile values (?,?,?)', batch)
    refs.commit()
    refs.execute('create index tile_xy on tile(x,y)')
    refs.commit()
    print('Spatial cell index built', flush=True)
    # A temporary file allows a streaming indexed join without holding payloads in RAM.
    index_path = output / '_tile_index.sqlite3'
    disk_index = sqlite3.connect(index_path)
    refs.backup(disk_index)
    disk_index.close(); refs.close()
    source.execute('attach database ? as tile_index', (str(index_path),))

    manifest_cells = []
    current = None; handle = None; count = 0; total = 0
    def close_cell():
        nonlocal handle, count, total
        if handle is None: return
        handle.write(b']}'); handle.close()
        x, y = current
        path = output / f'{x}_{y}.json.gz'
        size = path.stat().st_size; total += size
        if total > maximum_bytes: raise ValueError(f'Published cells exceed {maximum_bytes} bytes')
        manifest_cells.append({'file': path.name, 'bbox': [round(x * SIZE, 6), round(y * SIZE, 6), round((x + 1) * SIZE, 6), round((y + 1) * SIZE, 6)], 'count': count})
        if len(manifest_cells) % 1000 == 0: print(f'Wrote {len(manifest_cells)} cells', flush=True)
        handle = None
    for x, y, payload in source.execute('select t.x,t.y,f.payload from tile_index.tile t join facilities f on f.pk=t.pk order by t.x,t.y,t.pk'):
        if (x, y) != current:
            close_cell(); current = (x, y); count = 0
            handle = gzip.GzipFile(filename=str(output / f'{x}_{y}.json.gz'), mode='wb', compresslevel=6, mtime=0)
            handle.write(b'{"type":"FeatureCollection","features":[')
        feature = json.loads(payload)
        feature['properties'].pop('raw', None)
        if count: handle.write(b',')
        handle.write(json.dumps(feature, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
        count += 1
    close_cell()
    source.close()
    index_path.unlink()
    timestamp = datetime.now(timezone.utc).isoformat()
    manifest = {'format': 'geojson-gzip-v2', 'cells': manifest_cells, 'source': '臺北市資料大平臺 · 官方 XML 批次匯入分區資料',
                'source_updated_at': min((m['source_updated_at'] for m in imported if m.get('source_updated_at')), default=None),
                'published_at': timestamp, 'imports': imported, 'sampled': False,
                'coverage': '已匯入資料集的全市分區；不代表所有管理機關或尚未匯入類別均完整',
                'total_features': actual, 'cell_bytes': total}
    (output / 'index.json').write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')))
    if destination.exists():
        previous = destination.with_name(destination.name + '.previous')
        if previous.exists():
            import shutil
            shutil.rmtree(previous)
        destination.rename(previous)
        try:
            output.rename(destination)
        except BaseException:
            previous.rename(destination)
            raise
        import shutil
        shutil.rmtree(previous)
    else: output.rename(destination)
    print(f'Exported {len(manifest_cells)} cells, {total / 1e6:.1f} MB compressed, {manifest["total_features"]} source features')
    return manifest

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--db', default='data/undercity.sqlite3')
    p.add_argument('--out', default='public/data')
    p.add_argument('--max-bytes', type=int, default=900_000_000)
    args = p.parse_args()
    export(Path(args.db), Path(args.out), args.max_bytes)
