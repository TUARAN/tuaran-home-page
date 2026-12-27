import datetime, json, logging, logging.handlers, os, re, signal, subprocess, time
from pathlib import Path
from http.client import HTTPConnection

ROOT = Path(__file__).resolve().parent
APP = '/Applications/T3 Code (Beta).app'
EXE = APP + '/Contents/MacOS/T3 Code (Beta)'
DATA = Path.home()/'.t3/userdata/server-runtime.json'
LOG = logging.getLogger('guard')
LOG.setLevel(logging.INFO)
LOG.addHandler(logging.handlers.RotatingFileHandler(ROOT/'events.log', maxBytes=262144, backupCount=2))

def run(*args):
    p = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=10, text=True, errors='replace')
    return p.stdout.strip() if p.returncode == 0 else ''

def processes():
    rows = run('/bin/ps','-axo','pid=,ppid=,comm=')
    if not rows:
        raise RuntimeError('ps')
    return {int(a):(int(b),c) for a,b,c in (line.split(None,2) for line in rows.splitlines() if len(line.split(None,2)) == 3)}

def http(port,path='/'):
    conn = HTTPConnection('127.0.0.1',port,timeout=5)
    try:
        conn.request('GET',path)
        return conn.getresponse().status
    except Exception:
        return 0
    finally:
        conn.close()

def backend(ps):
    try:
        d = json.loads(DATA.read_text())
        pid,port = int(d['pid']),int(d['port'])
        parent,exe = ps[pid]
        if pid > 1 and exe == EXE and ps[parent][1] == EXE and 0 < port < 65536:
            return pid,port
    except (OSError,ValueError,TypeError,KeyError):
        pass
    return None

def tunnel(ps,pid):
    for child,(parent,path) in ps.items():
        if parent != pid or not path.endswith('/cloudflared'):
            continue
        ports = run('/usr/sbin/lsof','-nP','-a','-p',str(child),'-iTCP','-sTCP:LISTEN','-Fn')
        for port in re.findall(r'^n127\.0\.0\.1:(\d+)$',ports,re.M):
            if http(int(port),'/ready') == 200:
                return 'ready'
        return 'reconnecting'
    return 'absent'

class Guard:
    def __init__(self):
        self.since = {}
        self.last = {}
        self.awake = None
        self.previous = None

    def due(self,key,bad,delay,cooldown,now):
        if not bad:
            self.since.pop(key,None)
            return False
        if now-self.since.setdefault(key,now) < delay or now-self.last.get(key,-1e10) < cooldown:
            return False
        self.last[key] = now
        return True

    def tick(self,now):
        self.actions = []
        power = run('/usr/bin/pmset','-g','batt')
        if 'AC Power' in power:
            self.unplug = now
        pct = re.search(r'(\d+)%',power)
        awake = 'AC Power' in power or (pct and int(pct[1]) > 25 and now-getattr(self,'unplug',-1e10) < 3600)
        if awake and (not self.awake or self.awake.poll() is not None):
            self.awake = subprocess.Popen(['/usr/bin/caffeinate','-i','-w',str(os.getpid())])
        elif not awake and self.awake and self.awake.poll() is None:
            self.awake.terminate()
        wifi = run('/usr/sbin/networksetup','-getairportpower','en0')
        if self.due('wifi',wifi.endswith(': Off'),90,600,now):
            self.actions.append("wifi")
            LOG.info('%s requesting Wi-Fi on',stamp())
            run('/usr/sbin/networksetup','-setairportpower','en0','on')
        ps = processes()
        app = any(path == EXE for _,path in ps.values())
        if self.due('open',not app,30,180,now) and Path(APP).exists():
            self.actions.append("open")
            LOG.info('%s requesting T3 launch',stamp())
            run('/usr/bin/open','-g',APP)
        server = backend(ps)
        if server != getattr(self,'server',None):
            self.since.pop('hung',None)
            self.server = server
        code = http(server[1]) if server else 0
        if self.due('hung',server and not code,300,1800,now):
            # T3 desktop supervises this child. Never signal the GUI or a tunnel.
            if backend(processes()) == server and not http(server[1]) and backend(processes()) == server:
                self.actions.append("backend")
                LOG.warning('%s unresponsive backend, requesting graceful exit pid=%d',stamp(),server[0])
                os.kill(server[0],signal.SIGTERM)
        return dict(app=app,backend_pid=server[0] if server else None,http=code,
                    tunnel=tunnel(ps,server[0]) if server else 'unknown',
                    wifi=wifi,ipv4=bool(run('/usr/sbin/ipconfig','getifaddr','en0')),
                    power=power.splitlines()[0] if power else 'unknown',
                    guard_awake=bool(self.awake and self.awake.poll() is None))

def stamp():
    return datetime.datetime.now().astimezone().isoformat(timespec='seconds')

if __name__ == '__main__':
    os.umask(0o077)
    g = Guard()
    while True:
        try:
            state = g.tick(time.monotonic())
        except Exception as exc:
            g.since.clear()
            state = dict(error=type(exc).__name__)
        if state != g.previous:
            LOG.info('%s %s',stamp(),state)
            g.previous = state
        tmp = ROOT/'status.tmp'
        tmp.write_text(json.dumps(dict(updated=stamp(),**state),indent=2)+'\n')
        tmp.replace(ROOT/'status.json')
        try:
            from recorder import record
            record(int(time.time()), state, g.actions)
        except Exception as exc:
            LOG.error('%s queue error %s', stamp(), type(exc).__name__)
        time.sleep(30)
