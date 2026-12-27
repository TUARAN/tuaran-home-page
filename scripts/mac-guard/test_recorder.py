import json
import tempfile
import time
from pathlib import Path
from unittest.mock import patch
import recorder
import upload

with tempfile.TemporaryDirectory() as tmp:
    recorder.ROOT = Path(tmp)
    now = int(time.time())
    state = dict(app=True, wifi='Wi-Fi Power (en0): On', ipv4=True, http=200,
                 tunnel='ready', power='AC Power', guard_awake=True, backend_pid=9876)
    recorder.record(now-31*86400, state, [])
    recorder.record(now-30, state, [], True)
    recorder.record(now, state, ['open'])
    recorder.record(now, state, [])
    db = recorder.connect()
    assert db.execute('SELECT COUNT(*) FROM samples').fetchone()[0] == 2
    with patch.object(upload,'send',side_effect=TimeoutError):
        try:
            upload.sync(db)
        except TimeoutError:
            pass
    assert db.execute('SELECT SUM(sent) FROM samples').fetchone()[0] == 0
    with patch.object(upload,'send') as send:
        upload.sync(db)
        upload.sync(db)
        send.assert_called_once()
        samples = [json.loads(r[1]) for r in send.call_args.args[0]]
        assert samples[1]['legacy'] and samples[0]['actions'] == ['open']
        assert 'backend_pid' not in samples[0] and samples[0]['wifi']
    assert db.execute('SELECT SUM(sent) FROM samples').fetchone()[0] == 2
    db.close()
print('PASS retention, privacy, duplicate, timeout and replay')
