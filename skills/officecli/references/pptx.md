# OfficeCLI PowerPoint 参考（.pptx）

先读 `../SKILL.md`。**新建 PPT 及微调有生成脚本的 PPT 一律走 `ppt` Skill，不用本工具**；本文件仅用于原地修改无生成脚本的已有 `.pptx`（保留原母版与样式）或制作 PowerPoint Morph / 3D `.glb` 动效。

## 寻址、图层与常用命令

修改已有演示文稿前先查 outline、slide tree、masters/layouts、theme、notes 与 comments，复用既有母版与占位符。

- 创建关键形状时显式指定 `name`，后续优先用 `@name=` 或 `@id=` 定位；结构修改后重读页面。
- `layout=blank` 的标题是普通 shape（outline 显示为 untitled）；需要大纲标题语义时使用带标题占位符的 layout。
- 图层顺序（Z-order）由插入顺序决定：背景与装饰先插，前景文本最后插。同一形状内混排样式时添加 paragraph/run，而非叠加多个文本框。
- 连接线（connector）先命名端点形状再通过路径挂接 `from`/`to`，回读确认连接生效；表格先写入内容再对单元格内的 paragraph/run 设样式；页内跳转链接指向存在的 1-based 页码。

常用命令形状（完整属性见 `officecli help pptx`）：

```bash
officecli add "$FILE" / --type slide --prop layout=blank --prop background=FFFFFF
officecli add "$FILE" '/slide[1]' --type shape --prop name=HeroTitle --prop text="Title" --prop x=1.5cm --prop y=1cm --prop width=30cm --prop height=2.5cm --prop size=40 --prop bold=true
officecli add "$FILE" '/slide[2]' --type notes --prop text="Speaker notes."
officecli add "$FILE" '/slide[3]' --type connector --prop from='/slide[3]/shape[@name=StepA]' --prop to='/slide[3]/shape[@name=StepB]' --prop tailEnd=triangle
officecli add "$FILE" '/slide[N]' --type chart --prop chartType=line --prop data='ARR:0,2,5,9' --prop categories='Q1,Q2,Q3,Q4' --prop axismin=0
```

## 2D Morph 动效机制

Morph 属于播放器运行时特性（PowerPoint 365 / Keynote / WPS / PowerPoint Online 支持；HTML、静态图与 LibreOffice 仅显示静态帧或淡出）。

- 在目标页（第 N+1 页）设置 Morph 切换，速度/时长合并写在 `transition` 值中，**不要编造独立的 `morph.duration` 或 `transition.delay`**：
  ```bash
  officecli set "$FILE" '/slide[2]' --prop transition=morph
  # 指定速度或毫秒时长：transition=morph-slow 或 transition=morph-1500
  ```
- 相邻两页通过完全相同的形状名配对（命名空间建议 `!!scene-*` 跨段常驻、`!!actor-*` 演变主体、`#sN-*` 单页内容；失配或重名会静默退化为淡出）。应用 Morph 后 OfficeCLI 可能自动给存盘名称加 `!!` 前缀，`@name=` 寻址容忍前后缀，但回读过滤须用 `get '/slide[N]' --depth 1 --json` 配合 `jq` 的 `startswith("!!actor-")` / `startswith("!!scene-")`，避免把所有自动加 `!!` 的普通元素一并匹配。
- Shell 中含 `!!` 的名称必须加引号，多形状构建优先用单引号 JSON heredoc 走原子 `batch`。
- 退场元素（ghost）**不能删除**（删除会断开配对），须在目标页保留同名并移至画布外（标准宽屏 33.87×19.05cm，常规放 `x=36cm`）。退场状态每页独立，不会自动向后续页继承。
- 一次 Morph 切换内所有配对元素同步运动，需要错峰时插入中间关键帧页（单元素动画延迟不控制 Morph）。图表可作为外框配对但内部数据不插值（柱条生长用命名矩形实现）。调整页序后须重新核查相邻页配对与退场状态。

## 3D 模型（.glb）与 3D Morph

- v1.0.148 仅接受 `.glb`（`.fbx`、`.obj`、`.blend`、`.usdz` 或未打包 `.gltf` 需先转换）。
- **严禁克隆含 3D 模型的幻灯片**：克隆页会携带冻结的 3D XML 导致无法稳定配对，再添同名模型会产生重复元素触发 PowerPoint 报文件损坏。正确流程：先完成所有 2D 页面创建/克隆并清除继承的 3D XML，再在每页单独全新插入同名 `model3d`：
  ```bash
  officecli add "$FILE" '/slide[N]' --type model3d --prop src=model.glb --prop name=HeroModel --prop x=15cm --prop y=2cm --prop width=17cm --prop height=15cm --prop roty=60 --prop rotx=10
  ```
- 只操作暴露的位置、尺寸、名称与旋转属性（`x`/`y`/`width`/`height`/`rotx`/`roty`）；**严禁 raw-set** 相机深度、居中、`meterPerModelUnit`、`preTrans` 或底层 transform XML。

## PPTX 验收边界

用 `view issues` 检查越界元素与文本适配警告，用 `view html` 逐页检查静态布局与重叠。HTML 无法验证普通动画、Morph 插值、3D 渲染、超链接、Zoom、视频或最终字体替换——这些项必须明确告知用户在目标播放器（PowerPoint / WPS / Keynote）回放确认，不要标记为已视觉通过。
