# Mac 守护巡检

后台「站点维护 → Mac 守护」位于 `/admin/site-health?tab=mac-guard`。仅站长可读。接收端只记录单台 Mac 的状态，不接受命令。上线时先将 `migrations/0176_mac_guard.sql` 应用到后台绑定的 D1，再部署后台。未部署时上传器只发送 HEAD 探测。

## 记录和补传

- 用户登录后，`com.tuaran.t3-guard` 每轮检查结束时写入本机 `~/Library/Application Support/TuaranT3Guard/history.sqlite`。检查完成后等待 30 秒，因此耗时和调度延迟都可能造成空格。
- `com.tuaran.t3-guard-upload` 每分钟单独运行。检查 `sync.json` 的 result 和 pending。新数据先传，每轮最多补传 1200 条。只有收到条数相符的回执才标为已传。服务端按采样秒去重，按 15 分钟分组。
- 本机写入和服务端上报时分别清理超过 30 天的旧记录，服务端保留边界桶。停报期间不会自动删除。页面提供今天及前 29 个北京时间自然日。
- 每个 30 秒时段只计一次，有异常则优先记异常。空格包括未安装、尚未同步和漏检，补传后会更新。旧快照不计覆盖率。供电、保活单独展示。恢复请求不能证明恢复成功。
- 上报字段限采样秒、应用状态、HTTP 状态码、隧道状态、Wi-Fi 开关、是否有 IPv4、外接电源、保活、巡检错误标记、恢复动作类别和历史标记。不传 IP、SSID、任务内容和原始日志。

## 本机维护

守护脚本和上传脚本独立运行。更新前在 `scripts/mac-guard/` 分别运行 `/usr/bin/python3 -B test_guard.py` 和 `/usr/bin/python3 -B test_recorder.py`。把 guard.py 和 recorder.py 一同复制到上述私有目录，再用 `launchctl kickstart -k gui/$(id -u)/com.tuaran.t3-guard` 重载守护。上传器已安装时只需替换 upload.py 和 recorder.py，下一轮自动生效。首次安装上传器用 `/usr/bin/python3 scripts/mac-guard/install_upload.py`，要求已有守护和密钥。

上传使用只写专用随机凭据，私有目录权限 700，upload.key 权限 600，内容为 32 个随机字节的小写十六进制表示，不含换行。仓库只保存初始 SHA-256 指纹。轮换时在后台环境变量 MAC_GUARD_SHA256 设置新文件内容的 SHA-256 十六进制摘要并重新部署，然后替换本机文件。禁用时设为 disabled 并重新部署，删除覆盖值会恢复初始指纹。
