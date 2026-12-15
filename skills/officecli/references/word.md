# OfficeCLI Word 参考（.docx）

先读 `../SKILL.md`。本文件只记录 `.docx` 在 OfficeCLI 中的对象模型、命令契约与易错边界。

## 段落、Run 与结构定位

段落（paragraph）负责样式、对齐、段前段后间距（`spaceBefore`/`spaceAfter`）、缩进、制表位和分页（`pageBreakBefore=true`）；字符块（run）负责字体、字号、颜色、强调、语言和修订元数据。

段落含混排格式、超链接、域或修订时，只改目标 run 或查找匹配项，不要重建整段。任何结构增删改之后重读路径，再做基于位置的后续操作。大文档用 `view outline` / `query` 定位，不整篇 dump。

## 样式、目录、列表、表格与制表符

- 目录（TOC）只收录内置 Heading 样式或带 `outlineLvl` 的自定义样式，需在标题建好后再添加 TOC。
- `listStyle` 设在 paragraph 上。多级编号需先创建 abstract numbering 与 numbering instance，回读分配的 ID 后再赋 `numId`（错 ID 会破坏所有关联项）。
- 悬挂缩进参数：
  ```bash
  officecli add "$FILE" /body --type paragraph --prop text="条目内容" --prop indent=720 --prop hangingIndent=720
  ```
- 表格路径为 `tbl[N]/tr[N]/tc[N]`：先写入单元格文本再定位 run；行快捷操作只写内容，底纹、边框、对齐和字体写在 cell / paragraph / run 上。单元格内多条列表项需用多个独立列表段落，不用换行符；水平分隔线用段落底边框实现。
- 制表符前导符（tab leader）需要同时添加 tab-stop 子元素和实际制表符字符。

## 分节、页眉页脚与分栏

插入分节符会生成标记段落并导致后续 `p[N]` 路径偏移，每次分节后重读 `/body` 并核查 `/section[N]`。

- 首页不同页眉页脚：添加 `first` 类型 header/footer 或设置 section 的 `titlePage`，**不要编造 `differentFirstPage`**。空首页页脚可隐藏封面页码而默认页脚继续显示页码。奇偶页不同需开启对应开关并添加对应类型。
- 分栏切换（如通栏标题/摘要切双栏正文再切回单栏）：每处切换插入连续分节符并显式设置新节栏数，栏数不会自动恢复。

## 域（Fields）、公式（OMML）、批注与修订

- 优先使用类型化域（`PAGE`、`NUMPAGES`、`DATE`、`MERGEFIELD`、`REF`、`SEQ`、`PAGEREF`），仅在封装未暴露特定开关时用 raw `instruction`。Page X of Y 通过组合 `PAGE` 与 `NUMPAGES` 域子节点实现。
- OfficeCLI 无法计算真实分页（TOC、`PAGE`、`NUMPAGES`、`PAGEREF` 缓存会陈旧），需设置 `updateFields=true` 让 Word 打开时更新，并用 `get --depth 3` 验证域结构存在：
  ```bash
  officecli add "$FILE" / --type footer --prop type=default --prop align=center --prop field=page
  officecli add "$FILE" / --type toc
  officecli set "$FILE" /settings --prop updateFields=true
  ```
- 编号题注（`SEQ`）与交叉引用（`PAGEREF`），在新增或移动题注后执行 `recalcFields=seq` 重算并核查递增缓存：
  ```bash
  officecli add "$FILE" '/body/p[N]' --type field --prop fieldType=seq --prop identifier=Figure
  officecli add "$FILE" '/body/p[M]' --type field --prop fieldType=pageref --prop name=fig_arch
  officecli set "$FILE" / --prop recalcFields=seq
  ```
- 原生 OMML 数学公式（独立公式 `display`，行内公式 `inline`）：
  ```bash
  officecli add "$FILE" /body --type equation --prop mode=display --prop formula='x^2 + y^2 = z^2'
  officecli add "$FILE" '/body/p[N]' --type equation --prop mode=inline --prop formula='W_t'
  ```
  表格单元格内的公式必须挂在单元格内的段落（`p`）上，不能直接挂在 `tc[N]`；`\left...\right` 内含上下标解析失败时简化定界符。居中公式加右对齐编号同行时，在同一段落设居中与右对齐制表位，按「制表符 → inline equation → 制表符 → 编号」排布。
- 脚注和尾注在正文路径稳定后再添加。
- 批注与修订保持原生对象：修订用 run 级插入/删除/格式属性并保留原 run 格式；整段修订删除时须一并标记段落结束符，避免接受修订后残留空段。

## L3 原始 XML 边界

仅在无类型化操作可用时使用 raw XML：替换完整合法单元，保留原有 run 属性与关系 ID，显著空白加 `xml:space="preserve"` 并立即 `validate`。批注范围标记是段落的兄弟节点，绝不可放入 run 内；段落属性子元素顺序对 schema 敏感。

## Word 验收重点

`validate` 无法发现伪标题、陈旧域缓存、层级错位或混排格式丢失。除通用验收外，核查 `view outline`（标题层级、TOC 与分节数）、`view text`（无模板残留与转义泄漏）、代表性编辑段落的 `get --depth 3`（格式/链接/域/修订存活），以及 `view html` 逐页检查分页、分栏、表格溢出与页眉页脚碰撞。
