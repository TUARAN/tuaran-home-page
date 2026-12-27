"""Install the uploader next to an existing, provisioned Mac guard."""
import os
import plistlib
import shutil
import subprocess
from pathlib import Path

os.umask(0o077)
root = Path.home()/'Library/Application Support/TuaranT3Guard'
label = 'com.tuaran.t3-guard-upload'
job = Path.home()/'Library/LaunchAgents'/(label+'.plist')
if not (root/'upload.key').exists() or not (root/'guard.py').exists():
    raise SystemExit('Provision guard.py and upload.key first')
for name in ('recorder.py', 'upload.py'):
    shutil.copyfile(Path(__file__).with_name(name), root/name)
with job.open('xb') as out:
    plistlib.dump(dict(Label=label, ProgramArguments=['/usr/bin/python3', str(root/'upload.py')],
                       RunAtLoad=True, StartInterval=60, ProcessType='Background'), out)
subprocess.run(['/bin/launchctl','bootstrap','gui/'+str(os.getuid()),str(job)],check=True)
