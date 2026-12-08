"""Fail the full-stack deployment if a snapshot-sized database was mounted."""
import os
import sqlite3

database = os.environ.get('UNDERCITY_DB', '/app/data/undercity.sqlite3')
minimum = int(os.environ.get('UNDERCITY_MIN_ROWS', '900000'))
with sqlite3.connect(f'file:{database}?mode=ro', uri=True) as connection:
    count = connection.execute('select count(*) from facilities').fetchone()[0]
    systems = dict(connection.execute('select system, count(*) from facilities group by system'))
if count < minimum:
    raise SystemExit(f'Expected at least {minimum} rows in the mounted official database; found {count}. API will not start with the sample snapshot.')
print(f'Mounted database verified: {count} facilities, systems={systems}', flush=True)
