---
title: 浏览器自动化（playwright-cli）
name: playwright-cli
description: 驱动沙箱内置 Chromium 完成网页浏览、交互、截图、PDF 导出与前端调试。当需要打开网页、点击填表、抓取动态渲染内容、网页截图、录制操作视频、检查控制台报错或网络请求，或 curl 无法获取完整动态内容时使用。
---

# 浏览器自动化（playwright-cli）

沙箱内置了基于 Playwright 的后台常驻浏览器守护进程。每次命令复用同一个保活的浏览器上下文与页面状态：用 `snapshot` 获取带 `ref`（如 `e3`）的精简无障碍树定位元素；单步交互直接调子命令，循环翻页、条件等待或批量提取用 `run-code` 在同一页面上一次执行完。

## 命令入口

所有命令统一通过以下入口调用（后台自动拉起并复用 `/usr/local/bin/chromium`；下文示例均省略此入口前缀）：

```bash
playwright-cli <command> [args...]
```

## 页面感知与元素定位

每次导航或交互后会自动在 `/tmp/playwright-cli/` 下输出快照文件（`page-*.yml`）。

```bash
snapshot                              # 获取当前页面无障碍快照与元素 ref 标号
snapshot "#main" --depth=4            # 只看局部容器或限制层级深度
snapshot --boxes                      # 附带每个元素的坐标尺寸 [box=x,y,w,h]
eval "el => el.textContent" e5        # 读取快照未展示的 DOM 属性或文本
```

命令中的目标元素 `<target>` 默认填快照里的 `ref`（如 `e15`），也可直接填 CSS 选择器或 `getByRole('button', { name: 'Submit' })`。

## 常用交互与导航

```bash
open https://example.com              # 启动或复用浏览器并打开网址（加 --persistent 持久化存储目录）
goto https://example.com/next         # 当前标签页跳转（另有 go-back / go-forward / reload）
click e3                              # 点击（另有 dblclick / hover / drag <src> <dst>）
fill e5 "user@example.com" --submit   # 填入文本，--submit 自动回车（另有 type / press Enter）
select e9 "option-value"              # 下拉选择（另有 check / uncheck / upload ./file.pdf）
dialog-accept [text]                  # 接受弹窗（或 dialog-dismiss）
resize 1280 800                       # 调整视口尺寸（验证移动端传 375 812）
close                                 # 任务完成后关闭浏览器释放内存（或 kill-all）
```

## 执行 Playwright 代码（`run-code`）

需要循环、条件分支、复杂等待、Shadow DOM/Canvas 操作或批量提取数据时，传入**单个函数表达式** `async page => { ... }` 用一次 `run-code` 跑完：

```bash
run-code 'async page => {
  const rows = [];
  for (let i = 0; i < 3; i++) {
    rows.push(...await page.locator("tr.item").allTextContents());
    const next = page.getByRole("button", { name: "下一页" });
    if (!(await next.isVisible())) break;
    await next.click();
    await page.waitForLoadState("networkidle");
  }
  return rows;
}'
```

代码含 `$`、反引号或较长时，写进文件用 `run-code --filename=/tmp/fn.js` 执行，避免被外层 Shell 展开。无论内联还是文件，内容都必须是**单个函数表达式**：它会被包成 `(fn)(page)`，在无模块系统的隔离上下文里求值，没有 `require` / `import` / `process`。页面与浏览器 API（如 `document`、`performance`）放进 `page.evaluate(...)`，等待用 `page.waitForTimeout(...)`。

本地文件都在外层 Shell 处理：输入用子命令直接传（`fill e5 "$(cat /path/to/secret)"`、`upload ./file.pdf`），输出加全局 `--raw` 仅打印返回值再管道或重定向（`--raw run-code '...' > out.json` 或 `--raw eval '...' > out.json`）。

## 导出、多标签页、存储与调试

- **截图 / PDF / 录屏**：默认写到 `/tmp/playwright-cli/`；需要发给他人看的文件直接指定绝对路径，如 `screenshot --filename=/workspace/shared/page.png --full-page`（或传 `e5` 只截单个元素）、`pdf --filename=/workspace/shared/page.pdf`、`video-start /workspace/shared/demo.webm` / `video-stop`。
- **多标签页与多会话**：`tab-list`、`tab-new [url]`、`tab-select <index>`、`tab-close [index]`；传 `-s=<name>`（如 `-s=auth open ...`）隔离不同账号的独立浏览器会话。
- **登录态与存储**：`state-save auth.json` / `state-load auth.json` 保存或恢复完整登录态；另有 `cookie-list|get|set|delete|clear` 与 `localstorage-*`、`sessionstorage-*`。
- **控制台、网络与 Mock**：`console [warning|error]` 查看控制台日志，`requests` / `request <id>` 查看网络请求详情，`route "<pattern>" --status=200 --body='...'` 拦截或 Mock 接口，`tracing-start` / `tracing-stop` 录制完整执行轨迹。

## 沙箱环境事实

- 沙箱浏览器不支持实时流式人工接管。遇到二维码登录或图形验证码时，截图保存到 `/workspace/shared/` 发给对话方配合处理。
