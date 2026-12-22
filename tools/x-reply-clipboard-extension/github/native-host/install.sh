#!/usr/bin/env bash
set -euo pipefail
EXT_ID="${1:-}"
if [[ -z "$EXT_ID" ]]; then
  echo "用法: ./install.sh <Chrome 扩展 ID>" >&2
  exit 1
fi
ROOT="$(cd "$(dirname "$0")" && pwd)"
HOST_PY="$ROOT/ghia_gh_host.py"
TEMPLATE="$ROOT/com.tuaran.ghia_gh_cli.json"
chmod +x "$HOST_PY"
case "$(uname -s)" in
  Darwin)
    DEST="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
    ;;
  Linux)
    DEST="${XDG_CONFIG_HOME:-$HOME/.config}/google-chrome/NativeMessagingHosts"
    ;;
  *)
    echo "请手动复制 JSON 到本机 Chrome NativeMessagingHosts 目录。" >&2
    DEST="${XDG_CONFIG_HOME:-$HOME/.config}/google-chrome/NativeMessagingHosts"
    ;;
esac
mkdir -p "$DEST"
python3 - "$TEMPLATE" "$DEST/com.tuaran.ghia_gh_cli.json" "$HOST_PY" "$EXT_ID" <<'PY'
import json, pathlib, sys
template, out, host_py, ext_id = sys.argv[1:5]
data = json.loads(pathlib.Path(template).read_text())
data["path"] = host_py
data["allowed_origins"] = [f"chrome-extension://{ext_id}/"]
pathlib.Path(out).write_text(json.dumps(data, indent=2) + "\n")
print("已写入", out)
PY