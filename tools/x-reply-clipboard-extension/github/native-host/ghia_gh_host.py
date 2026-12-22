#!/usr/bin/env python3
"""Chrome native messaging host: run authenticated GitHub CLI for the extension."""
import json
import re
import shutil
import struct
import subprocess
import sys

GH = shutil.which("gh", path="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin") or "gh"
REPO_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,38}/[A-Za-z0-9_.-]{1,100}$")


def read_message():
    raw = sys.stdin.buffer.read(4)
    if not raw:
        sys.exit(0)
    length = struct.unpack("=I", raw)[0]
    if length <= 0 or length > 1_000_000:
        sys.exit(1)
    return json.loads(sys.stdin.buffer.read(length).decode("utf-8"))


def write_message(payload):
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("=I", len(data)))
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def gh_json(args):
    proc = subprocess.run(
        [GH, *args],
        capture_output=True,
        text=True,
        timeout=30,
    )
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or "gh failed").strip()
        raise RuntimeError(err.splitlines()[-1][:240])
    return proc.stdout.strip()


def gh_status(args):
    proc = subprocess.run([GH, *args, "--include"], capture_output=True, text=True, timeout=30)
    # gh exits with 0/1. The HTTP status is in the response header, including on 404.
    status = re.match(r"HTTP/[^ ]+ (\d{3})\b", proc.stdout)
    if not status or (proc.returncode and int(status[1]) < 400):
        raise RuntimeError("gh 未返回有效的 HTTP 状态，请核对登录和网络")
    return int(status[1])


def validate_repo(repo):
    if not REPO_RE.fullmatch(repo or ""):
        raise ValueError("仓库格式无效")
    return repo


def current_login():
    return gh_json(["api", "user", "-q", ".login"])


def starred(repo):
    owner, name = repo.split("/", 1)
    code = gh_status(["api", f"/user/starred/{owner}/{name}"])
    if code == 204:
        return True
    if code == 404:
        return False
    raise RuntimeError(f"无法确认 Star 状态（HTTP {code}）")


def star_repo(repo, expect_login):
    validate_repo(repo)
    login = current_login()
    if not login:
        raise RuntimeError("gh 未登录")
    if expect_login and login.lower() != str(expect_login).lower():
        raise RuntimeError(f"gh 登录账号是 @{login}，与面板 @{expect_login} 不一致")
    if starred(repo):
        return {"already": True}
    owner, name = repo.split("/", 1)
    code = gh_status(["api", "-X", "PUT", f"/user/starred/{owner}/{name}"])
    if code != 204:
        raise RuntimeError(f"Star 失败（HTTP {code}）")
    if not starred(repo):
        raise RuntimeError("Star 后回查仍未标星")
    return {"already": False}


def handle(message):
    cmd = message.get("cmd")
    if cmd == "whoami":
        return {"ok": True, "login": current_login()}
    repo = validate_repo(message.get("repo", ""))
    if cmd == "is_starred":
        return {"ok": True, "starred": starred(repo)}
    if cmd == "star":
        result = star_repo(repo, message.get("expectLogin", ""))
        return {"ok": True, **result}
    raise ValueError("未知命令")


def main():
    while True:
        try:
            message = read_message()
            write_message(handle(message))
        except Exception as error:  # noqa: BLE001 — return error to extension
            write_message({"ok": False, "error": str(error)})


if __name__ == "__main__":
    main()