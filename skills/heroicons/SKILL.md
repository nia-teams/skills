---
title: Heroicons — Rich HTML 图标规范
name: heroicons
description: Rich HTML 图标规范。当生成 Rich HTML 且内容中需要图标时自动触发。当准备在 HTML 中写 emoji 作为图标时也应触发——emoji 是禁止的，必须用 Heroicons SVG 替代。
---

# Heroicons — Rich HTML 图标规范

Rich HTML 中所有图标必须用 Heroicons SVG，**禁止 emoji**。

## 推荐写法：`<use>` 引用 sprite

Nia Teams web 启动时会把 89 个常用 Heroicons 作为 `<symbol>` 注入 sprite。直接引用即可：

```html
<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5">
  <use href="#icon-check" />
</svg>
```

小尺寸只改外层 `width`/`height`：

```html
<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5">
  <use href="#icon-magnifying-glass" />
</svg>
```

**为什么推荐**：DOM 节点少（每 icon 恒定 2 个）、Rich HTML 输出短、视觉和官方 Heroicons 完全一致。

### 安全约束

sanitize 管线**只允许** `href` 为 `#fragment-id` 格式（正则 `^#[A-Za-z][\w-]*$`）。以下一律剥离：

- `href="http(s)://..."` / `href="/sprite.svg#x"` — 禁止跨文档引用
- `href="javascript:..."` / `href="data:..."` — XSS 防御
- `xlink:href="..."` — 老式写法无差别移除

引用不存在的 id 时，浏览器 silently 渲染空方框，不报错。从下面列表里挑。

### 可用 icon id（89 个）

**通用操作**：`icon-check` `icon-x-mark` `icon-plus` `icon-minus` `icon-pencil` `icon-trash`

**箭头 / 方向**：`icon-arrow-left` `icon-arrow-right` `icon-arrow-up` `icon-arrow-down` `icon-chevron-left` `icon-chevron-right` `icon-chevron-up` `icon-chevron-down` `icon-arrows-pointing-out` `icon-arrow-path` `icon-arrow-down-tray` `icon-arrow-up-tray` `icon-arrow-top-right-on-square`

**状态 / 提示**：`icon-check-circle` `icon-x-circle` `icon-exclamation-circle` `icon-exclamation-triangle` `icon-information-circle` `icon-bell` `icon-shield-check` `icon-no-symbol`

**文件 / 文档**：`icon-document-text` `icon-document-duplicate` `icon-document-arrow-down` `icon-folder` `icon-photo` `icon-link` `icon-paper-clip` `icon-clipboard` `icon-clipboard-document` `icon-book-open` `icon-newspaper`

**用户 / 社交**：`icon-user` `icon-user-group` `icon-chat-bubble-left` `icon-chat-bubble-left-right` `icon-heart` `icon-hand-thumb-up` `icon-star`

**搜索 / 设置 / 导航**：`icon-magnifying-glass` `icon-cog-6-tooth` `icon-adjustments-horizontal` `icon-bars-3` `icon-ellipsis-horizontal` `icon-ellipsis-vertical` `icon-funnel` `icon-home` `icon-squares-2x2`

**技术 / 开发**：`icon-code-bracket` `icon-command-line` `icon-server` `icon-cloud` `icon-globe-alt` `icon-bolt` `icon-cpu-chip` `icon-signal` `icon-wrench` `icon-cube-transparent`

**时间**：`icon-calendar` `icon-clock` `icon-calendar-days`

**查看 / 安全**：`icon-eye` `icon-eye-slash` `icon-lock-closed` `icon-lock-open`

**创意 / 营销**：`icon-sparkles` `icon-light-bulb` `icon-rocket-launch` `icon-chart-bar` `icon-presentation-chart-line`

**联系 / 位置**：`icon-envelope` `icon-phone` `icon-map-pin` `icon-building-office`

**标签 / 收藏**：`icon-tag` `icon-archive-box` `icon-fire` `icon-academic-cap` `icon-gift` `icon-trophy` `icon-flag` `icon-megaphone` `icon-share`

## Fallback：inline path

sprite 里没有的 icon，或者输出环境不确定有 sprite（如独立 HTML 导出），用 inline path：

```html
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4.5 12.75L10.5 18.75L19.5 5.25" />
</svg>
```

path 可从 [heroicons.com](https://heroicons.com) 复制，outline 风格（24/outline）。sanitize 放行 inline SVG，两种写法都工作。

## 找不到合适的 icon

用语义最接近的；或者完全省略（不是每处都必须有图标）。**不要退化成 emoji。**
