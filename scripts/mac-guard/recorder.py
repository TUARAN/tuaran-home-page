"""Local queue. No network calls on the guard's inspection path."""
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DAY = 86400

def connect():
    db = sqlite3.connect(ROOT/'history.sqlite', timeout=0.5)
    db.execute('CREATE TABLE IF NOT EXISTS samples (ts INTEGER PRIMARY KEY, payload TEXT NOT NULL, sent INTEGER DEFAULT 0)')
    db.execute('CREATE INDEX IF NOT EXISTS pending ON samples(ts) WHERE sent=0')
    return db

def record(ts, state, actions, legacy=False):
    sample = dict(ts=ts, app=bool(state.get('app')), http=state.get('http', 0),
                  tunnel=state.get('tunnel','unknown'), wifi=state.get('wifi','').endswith(': On'),
                  ip=bool(state.get('ipv4')), ac='AC Power' in state.get('power',''),
                  awake=bool(state.get('guard_awake')), error='error' in state,
                  actions=actions, legacy=legacy)
    db = connect()
    try:
        with db:
            db.execute('INSERT OR IGNORE INTO samples(ts,payload) VALUES (?,?)', (ts,json.dumps(sample)))
            db.execute('DELETE FROM samples WHERE ts < ?', (ts-30*DAY,))
    finally:
        db.close()
