---
title: OfficeCLI — Word / Excel / 已有 PPTX 读写编辑
name: officecli
description: 创建、读取、检查或修改 Word（.docx）、Excel（.xlsx，含公式与报表），以及修改无生成脚本的已有 .pptx 或制作 Morph / 3D 动效时使用（新建或有生成脚本的 PPT 用 ppt Skill）。
metadata:
  nia-defer: "true"
  nia-trigger: "excel, xlsx, 表格, 电子表格, word, docx, 财务模型, 报表, 预算表, pptx, morph, 平滑切换, glb"
---

# OfficeCLI（v1.0.148）

沙箱已预装 `officecli` v1.0.148（不要运行安装脚本）。本指南只覆盖核心命令契约、静默失败坑与 Nia 沙箱边界。

## 按格式读取参考

只读本次任务涉及的参考文件：

- `.docx`：`references/word.md`
- `.xlsx`：`references/excel.md`
- `.pptx`（仅限原地修改无生成脚本的已有文件或制作 Morph / 3D 动效；新建及微调有生成脚本的 PPT 一律走 `ppt` Skill）：`references/pptx.md`

## 以 help 为权威

语法、schema、属性名、枚举值及非常用元素以内置帮助为准，不确定时先查再写；文档与 `help` 冲突时 `help` 优先：

```bash
officecli help
officecli help docx paragraph
officecli help pptx add chart
officecli help xlsx conditionalformatting --json
```

## 核心命令与操作层级

```bash
officecli create <file> [--json]
officecli open <file>
officecli view <file> outline|text|annotated|issues|html
officecli get <file> '<path>' --depth N --json
officecli query <file> '<selector>' --json
officecli add <file> '<parent>' --type <element> --prop key=value
officecli set <file> '<path>' --prop key=value
officecli remove <file> '<path>'
officecli move <file> '<path>' --after '<anchor>'
officecli swap <file> '<path1>' '<path2>'
officecli batch <file> --input commands.json --json
officecli close <file>
officecli validate <file>
```

优先顺序：L1 语义命令 → L2 类型化/点分属性 → L3 `raw`/`raw-set`/`add-part`（仅在 `help` 确认无类型化路由时使用，原始 XML 无 schema 保护）。

需要做程序化判断时加 `--json`，结果通常位于 `.data.results[]`。后续编辑优先使用稳定标识（Word `@paraId`、PPT `@id`/`@name`、批注 ID），结构变动后重读路径避免位置索引漂移。

`query` 不支持 `^=` 前缀选择器；按前缀筛选元素时用 `get <path> --depth 1 --json` 配合 `jq` 的 `startswith(...)`。

## 寻址、Shell 转义与 Batch 机制

- 路径为 1-based（`'/body/p[1]'`、`'/slide[1]'`，支持 `[last()]`）。
- `--index` 为 0-based，唯独 Excel 的 `add --type row|col --index N` 为 1-based。
- 含方括号的路径加引号；属性一律通过 `--prop key=value` 传入，不要编造 `--name` 等独立参数。
- 含 `$` 的值用单引号包裹，避免双引号将 `$35M` 展开为 `M`。
- 文本值中的 `\n` 和 `\t` 会被解析；回读确认无字面 `\$`、`\n` 或 `\t` 泄漏。
- 含 `$`、`!` 或引号的 JSON 输入用单引号 heredoc 保护（防止变量展开与历史扩展）。
- 查找替换无匹配时仍可能静默返回退出码 0，必须加 `--json` 校验匹配次数。
- `batch` 默认原子执行：返回每项结果，任意一项失败则全部回滚。仅在需要保留部分成功项时加 `--best-effort`；`--stop-on-error` 只控制遇错是否中止，不改变原子性。

## 刷盘与验收边界

多命令连续编辑先 `open` 常驻进程以提升性能。在任何外部工具读取文件之前（Python 库、Office、渲染、上传、交付），**必须执行 `officecli close <file>`** 将常驻变更刷盘；OfficeCLI 自身读取可见常驻态，外部读取只能看到落盘文件。

验收顺序：回读关键文本/公式/结构 → `validate` 与 `view issues` → 外观重要时执行 `view html` 逐页/逐表检查渲染结果。退出码 0 与 `validate` 通过只代表 OOXML 结构合法，无法保证语义、算术、缓存或视觉排版正确。最终只交付已 `close` 的成品（登录可见放 `shared/`，公开访问放 `public/`，中间文件放别处）。

## Nia 沙箱互操作边界

- OfficeCLI 内置的旧版格式插件、PDF 导出器和截图浏览器在沙箱不可用，预览用 `view html`。
- 平台 `office parse` 可能将 OfficeCLI 生成的 `.xlsx` 读为空（字符串单元格存储形式差异），检查 `.xlsx` 内容用 OfficeCLI 自身回读。
- 修改公式依赖的上游输入会清空受影响单元格缓存并标记 `fullCalcOnLoad`，导致只读缓存的外部解析器（如 `openpyxl(data_only=True)`、pandas）看到空值或旧值（公式本身仍在）。下游需依赖缓存值时，按 `references/excel.md` 重新下发公式并核验 `cachedValue`；使用现代函数时注意旧版客户端兼容性。
