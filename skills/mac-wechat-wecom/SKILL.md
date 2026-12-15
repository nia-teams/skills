---
title: Mac 微信与企业微信读取
name: mac-wechat-wecom
description: 在已连接的 Mac 电脑上读取微信（WeChat 4.x）与企业微信（WeCom）未读状态、明文附件、企业微信 AX 会话树及个人微信单窗口 OCR 聊天记录，支持锁屏下通过 ~/.nia/bin/locked-use 静默读取。
metadata:
  nia-defer: "true"
  nia-trigger: "我的微信, 我微信, 我的企微, 我企微, 我的企业微信, 我企业微信, 电脑微信, 电脑企微, 电脑上的微信, 电脑上的企微, 电脑上的企业微信, mac微信, mac企微, mac上的微信, mac上的企微, 微信窗口, 企微窗口, 企业微信窗口, 微信客户端, 企微客户端, 看我微信, 看我的微信, 看我企微, 看我的企微, 读我微信, 读我的微信, 打开我的微信, 打开我的企微, 打开我的企业微信"
---

# Mac 微信与企业微信读取

Mac 端个人微信（`WeChat.app` / `微信.app`）与企业微信（`企业微信.app` / `WeCom.app`）本地消息数据库均为加密存储，读取通过两条路径完成：桌面窗口（企业微信走 `AXUIElement` 语义树，个人微信 4.x 走单窗口截屏 + 本机 Apple Vision OCR）与本地明文附件目录。

执行前先读取 `mac-computer-use` Skill：连接授权与休眠、TCC 权限探测与设置页跳转、锁屏受控操作（`~/.nia/bin/locked-use`）、脚本运行环境（`xcode-select -p` 与内置 JXA）、Retina 逻辑点换算、滚轮/剪贴板注入及操作前告知等通用规则均按 `mac-computer-use` 执行，本文仅写微信与企业微信专属做法。

## 窗口定位、角标与附件目录

- **Dock 未读角标**（零 TCC 权限，锁屏状态下可直接读取，不触发屏幕点亮）：
  ```bash
  lsappinfo info -only StatusLabel "WeChat" 2>/dev/null || lsappinfo info -only StatusLabel "微信" 2>/dev/null
  lsappinfo info -only StatusLabel "企业微信" 2>/dev/null || lsappinfo info -only StatusLabel "WeCom" 2>/dev/null
  ```
- **唤起主窗口与登录态判定**：用户常以 `⌘W` 关闭主窗口留后台驻留，读取窗口前先执行 `open -a` 恢复窗口，再用 JXA `CGWindowListCopyWindowInfo(17, 0)` 按 `kCGWindowOwnerName`（`微信` / `WeChat` / `企业微信` / `WeCom`）取面积最大的 `kCGWindowLayer === 0` 窗口。若主窗口呈窄竖小窗（宽高接近 `280x380`）或无主窗口，说明处于未登录扫码态，请用户先在电脑上登录。
- **锁屏下操作与定时巡检**：锁屏探测、状态/版本校验、租约穿透、右键流程、收尾 `end` 与退出码处理均按 `mac-computer-use` 执行。微信/企微专属注意点：
  - 定时监控未读变化时，平时只轮询 `lsappinfo` 的 Dock 角标，未读数增加时再调 `locked-use` 读窗口，避免无消息时频繁唤醒屏幕。
  - 个人微信用 `--app WeChat`（中文环境不确定时兼容 `--app 微信`），语音气泡「转文字」走 `locked-use click --button right`；企业微信 AX 树读取放进 `locked-use exec -- ...` 执行。
- **已下载明文附件检索**：微信与企业微信中已点开或下载的文档、表格、PPT 与图片明文存放在应用沙箱容器内：
  - 个人微信 4.x：`~/Library/Containers/com.tencent.xinWeChat/Data/Documents/xwechat_files/`（账号子目录下 `msg/file/<YYYY-MM>/`、`msg/attach/`）
  - 个人微信 3.x：`~/Library/Containers/com.tencent.xinWeChat/Data/Library/Application Support/com.tencent.xinWeChat/`
  - 企业微信：`~/Library/Containers/com.tencent.WeWorkMac/Data/Documents/Profiles/`（各 Profile 下 `Caches/Files/`、`Caches/Images/`）
  - 检索与读取：先用 `mdfind '(kMDItemFSName == "*关键词*"cd)' | grep -E 'xinWeChat|WeWorkMac'` 查 Spotlight 索引定位路径，未命中再用 `find` 遍历上述容器目录；实际读取、`mac_transfer` 拉取或遍历容器目录前的弹窗告知与拒权跳转，按 `mac-computer-use` 的零权限层与完全磁盘访问权限规则执行。

## 企业微信：AX 语义树读取（需「辅助功能」权限）

企业微信暴露完整 `AXUIElement` 语义树，无需屏幕录制权限。按内容特征识别主窗口内的三类 `AXTable`（当前版本遍历顺序通常依次为分组表、会话表、消息表，以行内文本特征为准）：

- **分组导航表**：行内 `AXStaticText` 含「全部」「未读」「外部聊天」等分类词。仅看 `@微信` 外部客户时，对含 `外部聊天` 的 `AXRow` 执行 `AXPress`。
- **会话列表表**：每条 `AXRow` 含会话名称、`@微信` 标签、最新消息摘要、时间与未读数。切换会话直接对目标 `AXRow` 执行 `AXPress` 或设 `AXSelected = true`。
- **消息流表**：每条 `AXRow` 的 `AXStaticText` 包含发送者姓名、发送时间与完整消息正文。

若本机已安装命令行开发者工具（`xcode-select -p` 返回 0），可用单个临时 Swift 脚本调用 `ApplicationServices` 遍历输出 JSON；未安装时使用 `osascript` 调用 `System Events` 读取 `table` 的 `rows` 与 `static texts`。

## 个人微信 4.x：单窗口截屏与 Vision OCR（需「辅助功能 + 屏幕录制」）

个人微信 4.x 窗口内 AX 树为空，通过单窗口截屏与 macOS 内置 `Vision` 框架提取带归一化坐标的文字行：

```bash
screencapture -x -o -l <windowID> /tmp/nia_wx_win.png && [ -s /tmp/nia_wx_win.png ] && osascript -l JavaScript -e '
  ObjC.import("Foundation");
  ObjC.import("Vision");
  const url = $.NSURL.fileURLWithPath("/tmp/nia_wx_win.png");
  const req = $.VNRecognizeTextRequest.alloc.init;
  req.setRecognitionLevel(0);
  req.setUsesLanguageCorrection(true);
  req.setRecognitionLanguages($(["zh-Hans", "zh-Hant", "en-US"]));
  const handler = $.VNImageRequestHandler.alloc.initWithURLOptions(url, $({}));
  handler.performRequestsError($([req]), null);
  const obs = req.results ? req.results.js : [];
  const lines = obs.map(r => {
    const b = r.boundingBox;
    return {
      y: +(1 - b.origin.y - b.size.height).toFixed(3),
      x: +b.origin.x.toFixed(3),
      w: +b.size.width.toFixed(3),
      text: r.topCandidates(1).objectAtIndex(0).string.js
    };
  }).sort((a, b) => Math.abs(a.y - b.y) < 0.012 ? a.x - b.x : a.y - b.y);
  JSON.stringify(lines, null, 2);
'
```

- **版面特征定位与截图清理**：先根据识别结果中会话列表与消息区的水平分布确定分界线（默认窗口宽度下左栏会话列表通常在 `x < 0.28` 左右，右侧为当前会话消息区，比例仅作参考）：
  - 左栏每行包含联系人/群名、时间与消息摘要；
  - 右侧消息区顶部为当前会话标题，靠左对齐的文本块为对方消息，靠右对齐（通常 `x + w > 0.90`）的文本块为己方发出消息，居中短文本为时间戳或系统提示。
  - 读完文字（若消息含图片、图表或复杂排版，先用 `mac_transfer` 将 `/tmp/nia_wx_win.png` 拉回沙箱看图）后，再执行 `rm -f /tmp/nia_wx_win.png` 删除临时截图。
- **切换目标会话**：切换前先告知用户即将操作微信窗口。目标会话已在左栏可见时，按 `mac-computer-use` 的逻辑点公式换算该行坐标点击切换；不在可见列表时，按 `mac-computer-use` 的 `pbcopy` 方式写入搜索词，激活微信后发 `⌘F`、`⌘V` 与回车（`key code 36`）进入目标会话，完成后重截单窗口验证右侧顶部会话标题已切换。

## 历史消息翻页拼接

需要读取超过一屏的历史消息时，先告知用户即将滚动窗口，再将光标移至消息区中心逻辑点（企业微信取消息流 `AXTable` 的中心，个人微信取右侧聊天区中心），按 `mac-computer-use` 的滚轮方法向上滚动，每次间隔 `0.3s` 重读消息表或重跑单窗口 OCR，按相邻两屏重叠的消息行去重合并，直至顶部最早记录连续两次不再变化。

## 安全边界

读取任务全程保持只读：不在底部聊天输入框聚焦状态下按回车或点击发送按钮。仅当用户明确要求发送消息时，先向用户核对目标联系人/群名与待发正文，确认后再执行输入与发送。
