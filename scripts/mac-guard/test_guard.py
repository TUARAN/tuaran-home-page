from unittest.mock import Mock
import guard as m
m.run=Mock(return_value='')
m.processes=Mock(return_value={})
m.backend=Mock(return_value=None)
m.http=Mock(return_value=0)
m.os.kill=Mock()
m.tunnel=Mock(return_value='absent')
m.LOG=Mock()
g=m.Guard()
g.tick(0)
assert not any(a.args[0]=='/usr/bin/open' for a in m.run.call_args_list)
g.tick(30)
g.tick(60)
assert sum(a.args[0]=='/usr/bin/open' for a in m.run.call_args_list)==1
m.processes.return_value={10:(1,m.EXE),11:(10,m.EXE)}
m.backend.return_value=(11,3773)
m.run.return_value='Wi-Fi Power (en0): Off'
m.http.return_value=200
for t in range(90,600,30): g.tick(t)
assert sum(a.args[0:2]==('/usr/sbin/networksetup','-setairportpower') for a in m.run.call_args_list)==1
m.os.kill.assert_not_called()
m.http.return_value=0
g.tick(600)
m.backend.return_value=(12,3773)
g.tick(890)
g.tick(900)
g.tick(1189)
m.os.kill.assert_not_called()
g.tick(1190)
g.tick(1220)
m.os.kill.assert_called_once_with(12,m.signal.SIGTERM)
print('PASS simulated launch, wifi, tunnel outage, backend change, timeout, cooldown')
