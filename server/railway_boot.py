"""Initialize the persistent SQLite from an uploaded ZIP, then start HTTP."""
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

database = Path(os.environ.get('UNDERCITY_DB', '/app/data/undercity.sqlite3'))
archive = database.parent / 'TaipeiUnderCity_v1.0.0_official_database.zip'
database.parent.mkdir(parents=True, exist_ok=True)

if not database.exists() and archive.exists():
    temporary = database.with_suffix('.importing')
    try:
        with zipfile.ZipFile(archive) as bundle, bundle.open('data/undercity.sqlite3') as source, temporary.open('wb') as target:
            shutil.copyfileobj(source, target, length=1024 * 1024)
        env = {**os.environ, 'UNDERCITY_DB': str(temporary)}
        subprocess.run([sys.executable, 'server/verify_full_db.py'], check=True, env=env)
        temporary.replace(database)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise

if database.exists():
    subprocess.run([sys.executable, 'server/verify_full_db.py'], check=True)
else:
    print('Official database not uploaded yet. Upload the ZIP to the volume and redeploy; API health will report database_ready=false.', flush=True)

os.execvp('uvicorn', ['uvicorn', 'server.railway_app:app', '--host', '0.0.0.0', '--port', os.environ.get('PORT', '8000')])
