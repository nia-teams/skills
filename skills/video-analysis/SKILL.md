---
title: 视频下载与分析
name: video-analysis
description: 下载视频并分析内容，产出结构化解读。
metadata:
  nia-defer: "true"
  nia-trigger: "抖音, 哔哩哔哩, b站, 小红书, tiktok, youtube, 视频链接, 分析视频, 下载视频, 解析视频, 视频下载, 视频分析, 这个视频, 这段视频, 那个视频, 这部视频, 的视频讲, 视频里"
---

# 视频下载与分析

把视频下载到 `/tmp/video/`，用 `read` 分析内容，产出结构化解读。

## 环境准备

按需检测安装 `ffmpeg` 与 `yt-dlp`，每次开始前清理残留目录：

```bash
which ffmpeg >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq ffmpeg >/dev/null 2>&1; }
which yt-dlp >/dev/null 2>&1 || pip install -q yt-dlp >/dev/null 2>&1
rm -rf /tmp/video && mkdir -p /tmp/video
```

## 下载策略

国内平台通过 `playwright-cli` 打开页面提取真实媒体流地址后下载；YouTube / TikTok 等免登录海外站直接走 `yt-dlp`。

### B 站（bilibili.com）

B 站采用音视频分离的 DASH 流：用浏览器打开视频页，从 `window.__playinfo__.data.dash` 取出 `video[0].baseUrl` 与 `audio[0].baseUrl`，带 `Referer: https://www.bilibili.com` 分别下载后用 `ffmpeg -i video.m4s -i audio.m4s -c copy /tmp/video/output.mp4 -y` 合并。

### 抖音（douyin.com）

浏览器打开视频页等待视频加载后，读取 `document.querySelector('video')?.currentSrc`（为空时从 `performance.getEntriesByType('resource')` 过滤 `/douyinvod/i`）以及 `document.cookie`。下载时同时带上 `Referer: https://www.douyin.com/`、`User-Agent` 和 `Cookie`，URL 放在 `--` 之后：

```bash
curl -L -o /tmp/video/output.mp4 \
  -H 'Referer: https://www.douyin.com/' \
  -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' \
  -H "Cookie: $COOKIE" \
  -- "$VIDEO_URL"
```

### 小红书（xiaohongshu.com）

用带 `xsec_token` 的原始分享链接打开笔记（`video.src` 是 `blob:` 不可直下），从 `performance.getEntriesByType('resource')` 过滤 `/sns-video.*xhscdn/i` 拿到直链，带 `Referer: https://www.xiaohongshu.com/` 下载。

### YouTube / TikTok（海外站）

```bash
yt-dlp -f 'best[height<=1080]' --no-playlist -o '/tmp/video/output.%(ext)s' '<URL>'
```

### 其他站点

浏览器打开后检查 `performance.getEntriesByType('resource')` 中的 `.mp4` 或 `.m3u8`（HLS 流用 `ffmpeg -i "<m3u8_url>" -c copy /tmp/video/output.mp4`），都没有再取 `video` 元素的 `src` / `currentSrc`。

下载完成后释放浏览器（`playwright-cli close`），并用 `ffprobe` 校验时长与体积非空：

```bash
ffprobe -v error -show_entries format=duration,size -of json /tmp/video/output.mp4
```

## 视频分析

`read` 支持视频且未超限时，直接 `read /tmp/video/output.mp4` 分析画面与音频（结束后执行 `rm -rf /tmp/video`）；否则走下方抽帧：

按时长选择抽帧频率（超 30 帧时可改用场景检测 `-vf "select='gt(scene,0.3)',scale=1280:-2" -vsync vfr`）：

```bash
mkdir -p /tmp/video/frames
DURATION=$(ffprobe -v error -show_entries format=duration -of csv=p=0 /tmp/video/output.mp4)
if [ -z "$DURATION" ] || ! echo "$DURATION" | grep -qE '^[0-9.]+$'; then echo "ffprobe failed"; exit 1; fi
FPS=$(echo "$DURATION" | awk '{if($1<30) print 0.5; else if($1<180) print 0.2; else if($1<600) print 0.1; else print 0.033}')
ffmpeg -i /tmp/video/output.mp4 -vf "fps=$FPS,scale=1280:-2" -q:v 3 /tmp/video/frames/frame_%04d.jpg -y
```

用 `read` 分批读取抽出的关键帧（每批 5–10 帧），围绕用户关心的问题整理视频概要、关键画面与时间轴变化、画面中的文字/数据/主体信息。分析结束后执行 `rm -rf /tmp/video` 清理临时文件。
