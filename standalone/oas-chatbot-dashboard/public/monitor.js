;(() => {
  const uat = {
    应用与模型: {
      image: ['镜像运行', '健康检查通过'],
      login: ['应用登录', '会话已建立'],
      directModel: ['GLM-5.3 直连', '独立凭证验证通过'],
      model: ['Chatbot 模型调试', '应用返回有效内容'],
      chat: ['对话查记忆', '命中项目代号'],
      knowledge: ['知识库', '命中发布前测试要求'],
    },
    沙箱与存储: {
      sandbox: ['沙箱运行', '执行及文件往返一致'],
      release: ['沙箱释放', '已确认销毁'],
      disk: ['网络磁盘', '可列出空间'],
      volume: ['本地持久卷', '未接入挂载探针'],
    },
    记忆质量: {
      project: ['项目代号召回', '命中项目代号'],
      drink: ['语义召回', '命中饮品偏好'],
      negative: ['无关问题过滤', '未召回无关记录'],
      custom: ['自定义记忆覆盖', '原 ID 更新并清理'],
      fact: ['事实记忆覆盖', '原 ID 更新并清理'],
    },
  }
  const production = {
    正式站公开入口: {
      portal: ['平台首页', '返回智能体平台 HTML'],
      script: ['主脚本', '同源 JavaScript 文件可读取'],
      style: ['样式表', '同源 CSS 文件可读取'],
    },
  }

  const reasons = {
    redirect: '已拒绝服务重定向',
    auth: '上游鉴权失败 · 401',
    dns: '握手失败 · 域名解析',
    network: '网络或响应异常',
    tls: 'TLS 连接失败',
    timeout: '请求超时',
    unexpected: '返回值不符合预期',
    rpc: 'MCP 协议异常',
    tool: '工具调用失败',
    pending: '未在等待期内验证更新',
    cleanup: '释放或清理未确认',
    stale: '发现残留或记录过多，已暂停写入',
    missing: '缺少配置',
    nohit: '未命中基准',
    irrelevant: '返回了无关记忆',
    duplicate: '已命中，存在重复',
    empty: '没有有效内容',
  }
  window.mountMonitor({
    uat,
    production,
    reasons,
    endpoint: '/api/history',
    origin: (r) => (r.source === 'local' ? '本地首测' : 'Mac 本地'),
    scope: (prod) =>
      prod
        ? '正式环境 · oas.139.com · 每两小时第 5 分钟检查入口资源。已核验控制台，OpenClaw 模型对话通过，消息与业务查询待接入。'
        : '测试环境 UAT · 每两小时整点检查 Chatbot 和配套服务。',
  })
})()
