---
title: Skill 编写规范
name: skill-authoring
description: 创建、修改或评审 skill 时使用。当需要把私有经验、工具用法或固定流程沉淀为 skill，或调整 skill 目录、frontmatter、召回触发与正文写法时触发，包括「把这个做成 skill」「这份 skill 帮我改」「怎么拆 skill」「skill 召回不准」这类场景。
---

# Skill 编写规范

本规范用于 Nia Teams 的 Skill 编写与维护。

## 一、格式

中央 skill 在 `/managed-skills/`（只读），自建 skill 在 `/workspace/skills/{skill-name}/SKILL.md`（附属资源放同目录）。

`SKILL.md` 顶部必填 YAML frontmatter：

```yaml
---
title: 面向人的文档标题
name: skill-name          # 与目录名一致
description: 索引注册、市场展示与语义召回用
---
```

扩展配置放 `metadata`，不新增其他顶层字段。

## 二、用之则行，舍之则藏

召回要同时做到该用时不漏、不用时不占注意力。

### description

模型倾向少触发 skill，靠 `description` 语义召回要做到两点：

- **Pushy**：写全适用场景、同义表达，以及用户没点破但实际需要的场景。
- **写模型会看到的场景**：匹配模型眼前看到的输入或任务，而不是思考到中间过程才出现的动作——进了中间思考很难回头召回 skill。

### Defer

用户一定会提到特定词来触发的 skill，可开启 Defer：平时不加载 `description`，消息命中 `nia-trigger` 时再加载。

```yaml
metadata:
  nia-defer: "true"
  nia-trigger: "ppt, 幻灯片, slides, 演示文稿"
```

`nia-trigger` 用逗号分隔同义表达（中文与长英文按子串匹配、不区分大小写，≤4 字符纯 ASCII 按词边界匹配）。不用泛词防误触发，同类 skill 允许词重叠。

## 三、传所不载

只写模型不知道的：私有事实、内部约定、特定工具与脚本用法，以及模型默认容易做偏的边界与标准。模型本来就会的常识和通用流程，不建 skill，也不写进正文。

Skill 正文本质是 Prompt，动笔前先完整阅读 `prompt-authoring`。
