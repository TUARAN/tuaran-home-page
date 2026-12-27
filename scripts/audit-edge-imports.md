# Edge 依赖检查

在仓库根目录运行 `npm run --silent edge:imports`。JSON 输出中，entries 是入口数，modules 是去重后的本地源码文件数。findings 中每个导入位置只保留一条示例引用链，line 指向链中倒数第二个文件，最后一项是模块名。语法错误或命中不兼容依赖时退出码为 1。warnings 列出需要人工检查的动态路径和无法解析的本地路径，不改变退出码。

范围包括 App Router 中通过字面量声明或从布局继承 Edge 的页面、路由以及根目录中间件。普通页面使用上层布局，API 路由不导入布局组件。脚本识别静态导入、再导出、字面量动态导入和未被局部变量遮蔽的 require，使用项目 jsconfig 的 baseUrl 和 paths，并跟随内容注册表的 Edge 替换规则。

工具仅检查本地源码引用。第三方包内部、构建器任意插件、运行时拼接路径及代码裁剪后的结果不在判定范围内。未命中仍需验证生产构建。升级 Next.js 时核对其内置解析器和原生模块兼容名单，修改 next.config 时同步核对替换规则。

回归命令为 `node --test tests/edge-imports.test.mjs tests/navigation/edge-runtime-pages.test.mjs`。
