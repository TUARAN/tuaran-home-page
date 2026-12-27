"""Run independently of T3 via launchd. Never follow redirects with a credential."""
import json
import os
import time
from http.client import HTTPSConnection
from recorder import ROOT, DAY, connect

PATH = '/api/admin/mac-guard'

def send(rows):
    conn = HTTPSConnection('admin.2aran.com', timeout=12)
    try:
        conn.request('HEAD', PATH)
        probe = conn.getresponse()
        probe.read()
        if probe.status != 204 or probe.getheader('X-Mac-Guard') != '1':
            raise RuntimeError('waiting for deployment')
        token = (ROOT/'upload.key').read_text().strip()
        body = '['+','.join(row[1] for row in rows)+']'
        conn.request('POST', PATH, body, {'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        res = conn.getresponse()
        if res.status != 200:
            raise RuntimeError('HTTP '+str(res.status))
        if json.loads(res.read(1024)) != {'accepted': len(rows)}:
            raise ValueError('ack')
    finally:
        conn.close()

def sync(db):
    cutoff = int(time.time())-30*DAY+120
    for _ in range(10):
        rows = db.execute('SELECT ts,payload FROM samples WHERE sent=0 AND ts>=? ORDER BY ts DESC LIMIT 120',(cutoff,)).fetchall()
        if not rows:
            break
        send(rows)
        with db:
            db.executemany('UPDATE samples SET sent=1 WHERE ts=?', [(row[0],) for row in rows])

if __name__ == '__main__':
    os.umask(0o077)
    db = connect()
    try:
        sync(db)
        result = 'ok'
    except Exception as exc:
        result = str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__
    pending = db.execute('SELECT count(*) FROM samples WHERE sent=0').fetchone()[0]
    (ROOT/'sync.json').write_text(json.dumps(dict(at=int(time.time()),result=result,pending=pending)))
