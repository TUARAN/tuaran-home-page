#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
home="$HOME/Library/Application Support/oas-hourly"
label=com.tuaran.oas-hourly
if [[ "$1" == "--production" ]]; then
  home="$home-prod"
  label="$label-prod"
fi
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$home" "$HOME/Library/LaunchAgents"
chmod 700 "$home"
cp mac.mjs send-report.mjs probes.mjs mcp.mjs "$home/"

node_path="$(node -p process.execPath)"
python3 - "$home" "$label" "$plist" "$node_path" "$1" "$2" <<'PY'
import os,sys,json,plistlib
home,label,plist,node,secrets,dashboard=sys.argv[1:]
with open(dashboard) as f: dest=json.load(f)
assert dest.get('origin') and len(dest.get('key',''))==64
with open(home+'/dashboard.json','w') as f: json.dump(dest,f)
os.chmod(home+'/dashboard.json',0o600)
production = secrets == '--production'
if production:
    env = {}
else:
    with open(secrets) as f: env=json.load(f)
    assert all(env.get(k) for k in ('UAT_URL','UAT_LOGIN','MEM_KEY','TOOLS_KEY','TEMPLATE'))
with open(home+'/settings.json','w') as f:
    json.dump(dict(environment="production" if production else "uat",env=env),f)
with open(plist,'wb') as f:
    plistlib.dump(dict(Label=label,WorkingDirectory=home,ProgramArguments=[node,home+'/mac.mjs'],
      StartCalendarInterval=[dict(Hour=h,Minute=5 if production else 0) for h in range(0,24,2)],EnvironmentVariables=dict(PATH=os.path.dirname(node)+':/opt/homebrew/bin:/usr/bin:/bin'),
      StandardOutPath=home+'/runs.log',StandardErrorPath=home+'/errors.log'),f)
PY
plutil -lint "$plist"
domain="gui/$(id -u)"
if launchctl print "$domain/$label" >/dev/null 2>&1; then launchctl bootout "$domain/$label"; fi
launchctl bootstrap "$domain" "$plist"
