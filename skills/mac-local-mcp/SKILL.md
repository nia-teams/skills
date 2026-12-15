---
title: Mac 本地 MCP 工具扩展
name: mac-local-mcp
description: 在已连接的 Mac 电脑上通过 ~/.nia/mcp.json 挂载本地 MCP 服务（stdio 与 Streamable HTTP）：接入现成社区 MCP、迁移本机 Claude/Cursor 已配置的 MCP、编写本地 stdio MCP 脚本，以及热加载后的当轮激活与验证。
metadata:
  nia-defer: "true"
  nia-trigger: "本地mcp, 本地 mcp, 本机mcp, 本机 mcp, mac mcp, 电脑mcp, 电脑上的mcp, mcp.json, 扩展mac工具, 给mac装工具, 给mac加工具, 给电脑加工具, 导入claude mcp, 导入cursor mcp, claude的mcp, cursor的mcp, claude里的mcp, cursor里的mcp"
---

# Mac 本地 MCP 工具扩展

已连接授权 Mac 的群聊除内置 `mac_*` 工具外，还可通过用户本机 `~/.nia/mcp.json` 挂载标准 MCP 服务（`stdio` 与 `Streamable HTTP`），将本机能力注册为云端可直接调用的结构化工具。

挂载前先做分流判断：单次文件读写或临时命令直接用 `mac_shell` / `mac_*` 执行；需要跨轮反复调用的结构化本机操作、已有现成社区 MCP、或用户要把本机 Claude / Cursor 里的本地工具接过来时，再写入 `~/.nia/mcp.json`。

## 配置文件契约（`~/.nia/mcp.json`）

采用标准 `mcpServers` JSON 格式：

```json
{
  "mcpServers": {
    "demo-stdio": {
      "command": "/opt/homebrew/bin/node",
      "args": ["/Users/<user>/.nia/mcp-servers/demo/index.mjs"],
      "env": { "LOG_LEVEL": "info" },
      "enabled": true,
      "instructions": "说明这组工具的用途"
    },
    "demo-http": {
      "type": "http",
      "url": "http://127.0.0.1:12306/mcp",
      "headers": { "Authorization": "Bearer <token>" },
      "instructions": "本机 HTTP MCP 服务"
    }
  }
}
```

- **绝对路径读写**：调用 `mac_read` / `mac_write` 时传入展开后的绝对路径 `/Users/<user>/.nia/mcp.json`（先用 `mac_shell` 取 `$HOME`），不直接传含 `~` 的字面量。
- **字段约束**：最多 16 个启用状态（`enabled` 省略默认为 `true`）的 server；名称匹配 `^[A-Za-z0-9-]{1,64}$` 且大小写不敏感唯一；`instructions` 可选，上限 500 字符。
- **传输协议**：含 `command` 走 `stdio`（自动包含用户登录环境 `PATH` 与 `~/.nia/bin`，随 Mac 客户端退出一并回收）；含 `url` 或 `type: "http"` 走 Streamable HTTP（兼容 JSON 与 SSE 响应）。
- **错误容错**：JSON 语法错误或 `mcpServers` 非对象时保留上一次有效配置，已生效的工具不会中断，但新配置不生效。

## 接入、自写与迁移

- **增量合并**：修改前先用 `mac_read` 读取当前 `/Users/<user>/.nia/mcp.json`，在原 `mcpServers` 对象上增量增删改，保留用户已有的其他条目。
- **环境与依赖预检**：挂载 `stdio` 服务前，先用 `mac_shell` 确认可执行文件绝对路径（如 `which node`、`which npx`、`which uvx`）及所需包已就绪，避免子进程拉起时因找不到命令或卡在首次下载而超时。
- **自写本地 MCP**：封装本机专用能力时，将脚本存放在固定目录（如 `/Users/<user>/.nia/mcp-servers/<name>/`），直接使用官方 MCP SDK 或按标准 JSON-RPC 2.0 `stdio` 协议实现（`initialize`、`tools/list`、`tools/call`，按需实现 `resources/list`、`resources/read`）后写入 `~/.nia/mcp.json`。
- **迁移本机既有配置**：复用用户本机已装好的 MCP 时，依次检查 `~/.claude.json`、`~/.cursor/mcp.json`、`~/Library/Application Support/Claude/claude_desktop_config.json`，向用户列出可迁移条目并确认后再合并写入。

## 热加载与当轮验收

写入 `/Users/<user>/.nia/mcp.json` 后自动热加载生效，无需重启 Mac 客户端或重开对话。本机拉起服务并同步目录后（通常 1–2 秒），分组 `mcp:mac-<设备ID后6位>-<serverName>` 会进入未激活的 MCP 服务列表：

1. 待对应分组出现后（刚写完尚未同步时稍等 1–2 秒），调用 `request_tools` 传入 `names: ["mcp:mac-<设备ID后6位>-<serverName>"]` 整组激活。
2. 实调一个只读或无副作用工具（或 `read_resource`）确认返回正常后再向用户交付；若持续未出现该分组或调用报错，检查 JSON 格式并用 `mac_shell` 直接试跑配置的命令排查 `stderr`。

## 安全边界

- **变更前告知**：在本机安装依赖，或新增、替换、删除 `~/.nia/mcp.json` 条目前，先告知用户具体改动内容。
- **会话级隔离**：本地 MCP 仅对已勾选授权该 Mac 的群聊可见，每次调用实时复核设备授权；多台 Mac 挂同名 server 按设备短 ID 自动隔离。
- **能力范围**：支持标准工具调用、`read_resource` 及图片/PDF 多模态返回；本地 MCP 不可触发平台 TaskBar 卡片或 MCP Apps，云端身份令牌不会发往本机进程。
