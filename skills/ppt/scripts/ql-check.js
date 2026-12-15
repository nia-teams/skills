#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { lint, formatIssues } from "/usr/local/lib/node_modules/quicklook-pptx-renderer/dist/lint.js";
import { PptxPackage } from "/usr/local/lib/node_modules/quicklook-pptx-renderer/dist/package/package.js";
import { readPresentation } from "/usr/local/lib/node_modules/quicklook-pptx-renderer/dist/reader/presentation.js";
import { shapeTextBox } from "/usr/local/lib/node_modules/quicklook-pptx-renderer/dist/mapper/shape-mapper.js";

const input = process.argv[2];
if (!input) {
  console.error("Usage: node ql-check.js <file.pptx>");
  process.exit(1);
}

const EMU = 12700; // 1pt = 12700 EMU
const TXT_L_INS = 91440;
const TXT_R_INS = 91440;
const TXT_T_INS = 45720;
const TXT_B_INS = 45720;
const TXT_DEFAULT_FONT = 1800; // 18pt in hundredths
const SLIDE_CHAR_WARN_LIMIT = 120;
const ORPHAN_CHAR_LIMIT = 2; // 孤 1~2 字均报错

// Skill 固定 10 款字体的逐字符宽度近似表（ASCII 32..126，单位 1/1000 em，区分 Regular / Bold）
// 汉字与全角标点在四款中文字体中均为等宽 1000/1000 em；沙箱无苹果原厂字体文件，西文字形宽度由同族开源字体 hmtx/AFM 按 quicklook-pptx-renderer 的 macOS fontkit xWidthAvg/upm 缩放近似（Menlo 为等宽真值）
const FONT_ASCII_WIDTHS = {"PingFang SC":{"r":[224,323,474,555,555,921,680,278,338,338,467,555,278,347,278,392,555,555,555,555,555,555,555,555,555,555,278,278,555,555,555,474,946,608,657,638,688,589,552,689,728,293,535,646,543,812,723,742,633,742,635,596,599,721,575,878,573,531,603,338,392,338,555,559,606,563,618,510,620,554,325,564,607,275,275,552,284,926,610,606,620,620,388,468,377,607,521,802,498,521,475,338,270,338,555],"b":[227,370,574,590,590,963,740,325,378,378,507,590,325,370,325,387,590,590,590,590,590,590,590,590,590,590,325,325,590,590,590,514,1007,641,681,656,714,615,585,717,757,330,568,686,578,853,749,770,667,770,682,624,625,748,619,915,627,580,613,378,387,378,590,567,626,591,644,527,644,581,372,597,640,304,306,604,315,964,641,626,644,644,436,495,421,637,576,863,562,574,511,378,296,378,590]},"Heiti SC":{"r":[224,323,474,555,555,921,680,278,338,338,467,555,278,347,278,392,555,555,555,555,555,555,555,555,555,555,278,278,555,555,555,474,946,608,657,638,688,589,552,689,728,293,535,646,543,812,723,742,633,742,635,596,599,721,575,878,573,531,603,338,392,338,555,559,606,563,618,510,620,554,325,564,607,275,275,552,284,926,610,606,620,620,388,468,377,607,521,802,498,521,475,338,270,338,555],"b":[227,370,574,590,590,963,740,325,378,378,507,590,325,370,325,387,590,590,590,590,590,590,590,590,590,590,325,325,590,590,590,514,1007,641,681,656,714,615,585,717,757,330,568,686,578,853,749,770,667,770,682,624,625,748,619,915,627,580,613,378,387,378,590,567,626,591,644,527,644,581,372,597,640,304,306,604,315,964,641,626,644,644,436,495,421,637,576,863,562,574,511,378,296,378,590]},"Songti SC":{"r":[256,308,376,574,550,923,779,196,364,364,478,580,327,346,327,352,557,471,558,557,555,558,558,549,558,562,327,327,580,580,580,432,912,718,670,691,770,652,629,741,853,405,402,731,625,975,796,767,641,767,715,567,659,797,714,1053,700,687,605,344,352,344,580,563,435,557,638,538,629,546,388,566,663,332,311,607,334,974,661,596,638,607,462,473,367,653,548,838,564,552,498,374,316,374,580],"b":[250,355,447,615,589,966,803,235,400,400,485,603,335,370,335,400,593,466,594,593,593,594,594,588,594,596,335,335,603,603,603,473,970,746,708,702,789,666,648,757,864,426,428,767,642,1001,815,785,673,785,751,597,695,818,734,1091,726,701,627,372,400,372,603,593,447,585,672,565,658,572,402,596,687,349,335,651,355,1008,685,623,671,640,500,499,393,678,578,874,599,582,517,380,338,380,603]},"Kaiti SC":{"r":[256,308,376,574,550,923,779,196,364,364,478,580,327,346,327,352,557,471,558,557,555,558,558,549,558,562,327,327,580,580,580,432,912,718,670,691,770,652,629,741,853,405,402,731,625,975,796,767,641,767,715,567,659,797,714,1053,700,687,605,344,352,344,580,563,435,557,638,538,629,546,388,566,663,332,311,607,334,974,661,596,638,607,462,473,367,653,548,838,564,552,498,374,316,374,580],"b":[250,355,447,615,589,966,803,235,400,400,485,603,335,370,335,400,593,466,594,593,593,594,594,588,594,596,335,335,603,603,603,473,970,746,708,702,789,666,648,757,864,426,428,767,642,1001,815,785,673,785,751,597,695,818,734,1091,726,701,627,372,400,372,603,593,447,585,672,565,658,572,402,596,687,349,335,651,355,1008,685,623,671,640,500,499,393,678,578,874,599,582,517,380,338,380,603]},"Avenir Next":{"r":[295,314,329,590,590,825,806,374,393,393,452,645,295,353,295,465,590,590,590,590,590,590,590,590,590,590,295,295,645,645,645,629,923,788,611,865,792,571,516,928,727,241,513,629,492,978,788,925,630,927,646,530,453,697,747,1022,648,630,511,374,644,374,645,532,374,727,726,689,729,692,334,716,649,213,216,534,213,998,649,697,726,726,320,413,361,647,590,885,511,571,452,374,715,374,645],"b":[310,310,398,620,620,952,752,310,420,420,487,664,310,465,310,509,620,620,620,620,620,620,620,620,620,620,310,310,664,664,664,620,819,819,642,863,775,575,531,929,752,310,531,686,487,996,819,929,620,929,642,575,465,708,775,996,752,686,553,354,708,354,664,553,310,730,730,708,730,708,310,730,664,266,288,642,266,1040,664,708,730,730,354,487,332,664,620,885,620,642,509,376,664,376,664]},"Futura":{"r":[278,296,310,555,555,777,759,352,370,370,426,607,278,333,278,438,555,555,555,555,555,555,555,555,555,555,278,278,607,607,607,592,869,741,575,815,745,537,486,874,684,226,483,592,463,921,741,871,593,873,608,499,427,656,703,962,610,593,481,352,606,352,607,501,352,684,683,648,686,651,315,674,611,200,203,503,200,940,611,656,683,683,302,389,340,609,555,833,481,537,426,352,673,352,607],"b":[298,298,383,596,596,915,724,298,404,404,468,638,298,447,298,489,596,596,596,596,596,596,596,596,596,596,298,298,638,638,638,596,787,787,617,830,745,553,511,894,724,298,511,660,468,958,787,894,596,894,617,553,447,681,745,958,724,660,532,340,681,340,638,532,298,702,702,681,702,681,298,702,638,255,277,617,255,1000,638,681,702,702,340,468,319,638,596,851,596,617,489,362,638,362,638]},"Georgia":{"r":[261,348,427,523,523,871,814,188,348,348,523,590,261,348,261,291,523,523,523,523,523,523,523,523,523,523,291,291,590,590,590,464,963,755,697,697,755,639,581,755,755,348,407,755,639,930,755,755,581,755,697,581,639,755,755,987,755,755,639,348,291,348,490,523,348,464,523,464,523,464,348,523,523,291,291,523,291,814,523,523,523,523,348,407,291,523,523,755,523,523,464,502,209,502,566],"b":[261,348,580,523,523,1045,871,291,348,348,523,596,261,348,261,291,523,523,523,523,523,523,523,523,523,523,348,348,596,596,596,523,972,755,697,755,755,697,639,813,813,407,523,813,697,987,755,813,639,813,755,581,697,755,755,1045,755,755,697,348,291,348,607,523,348,523,581,464,581,464,348,523,581,291,348,581,291,871,581,523,581,581,464,407,348,581,523,755,523,523,464,412,230,412,544]},"Didot":{"r":[248,331,405,497,497,827,773,179,331,331,497,560,248,331,248,276,497,497,497,497,497,497,497,497,497,497,276,276,560,560,560,441,915,717,662,662,717,607,552,717,717,331,386,717,607,883,717,717,552,717,662,552,607,717,717,937,717,717,607,331,276,331,466,497,331,441,497,441,497,441,331,497,497,276,276,497,276,773,497,497,497,497,331,386,276,497,497,717,497,497,441,477,199,477,537],"b":[248,331,552,497,497,994,828,276,331,331,497,567,248,331,248,276,497,497,497,497,497,497,497,497,497,497,331,331,567,567,567,497,924,718,663,718,718,663,607,773,773,387,497,773,663,938,718,773,607,773,718,553,663,718,718,994,718,718,663,331,276,331,577,497,331,497,553,441,553,441,331,497,553,276,331,553,276,828,553,497,553,553,441,387,331,553,497,718,497,497,441,392,219,392,517]},"DIN Alternate":{"r":[231,231,295,462,462,739,555,159,277,277,323,486,231,277,231,231,462,462,462,462,462,462,462,462,462,462,231,231,486,486,486,462,844,555,555,600,600,555,508,647,600,231,416,555,462,692,600,647,555,647,600,555,508,600,555,785,555,555,508,231,231,231,390,462,277,462,462,416,462,462,231,462,462,185,185,416,185,692,462,462,462,462,277,416,231,462,416,600,416,416,416,278,216,278,486],"b":[232,278,397,465,465,743,604,199,278,278,325,488,232,278,232,232,465,465,465,465,465,465,465,465,465,465,278,278,488,488,488,511,816,604,604,604,604,558,511,650,604,232,465,604,511,696,604,650,558,650,604,558,511,604,558,789,558,558,511,278,232,278,488,465,278,465,511,465,511,465,278,511,511,232,232,465,232,743,511,511,511,511,325,465,278,511,465,650,465,465,418,325,234,325,488]},"Menlo":{"r":[602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602],"b":[602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602,602]}};

const SYMBOL_MILLI_EM = {
  0x00b7: 500,  // ·
  0x00d7: 600,  // ×
  0x2013: 556,  // –
  0x2014: 1000, // —
  0x2018: 333,  // ‘
  0x2019: 333,  // ’
  0x201c: 500,  // “
  0x201d: 500,  // ”
  0x2022: 450,  // •
  0x2026: 1000, // …
  0x2192: 1000, // →
  0x2260: 600,  // ≠
  0x2264: 600,  // ≤
  0x2265: 600,  // ≥
};

const NO_LINE_START = new Set([..."，。、：；！？）》」』】〉》”’％%,.:;!?)]}"]);
const NO_LINE_END = new Set([..."（《「『【〈《“‘([{"]);

function isCjkOrFullwidth(code) {
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff01 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  );
}

function charWidthEmu(ch, fontName, bold, fontPt, spacingPt = 0) {
  const code = ch.codePointAt(0) || 0;
  let milliEm;
  if (isCjkOrFullwidth(code)) {
    milliEm = 1000;
  } else if (code >= 32 && code <= 126) {
    const tbl = FONT_ASCII_WIDTHS[fontName] || FONT_ASCII_WIDTHS["PingFang SC"];
    milliEm = (bold ? tbl.b : tbl.r)[code - 32];
  } else if (SYMBOL_MILLI_EM[code] != null) {
    milliEm = SYMBOL_MILLI_EM[code];
  } else if (code >= 0x1f300) {
    milliEm = 1000;
  } else {
    milliEm = 550;
  }
  return ((milliEm / 1000) * fontPt + spacingPt) * EMU;
}

function extractPlainText(textBody) {
  if (!textBody) return "";
  return textBody.paragraphs
    .map((p) => p.runs.map((r) => (r.type === "br" ? "\n" : r.text || "")).join(""))
    .join("\n")
    .trim();
}

function countVisibleNonPunctChars(str) {
  return [...str.replace(/[\s，。、：；！？）》」』】〉》”’（《「『【〈《“‘.,:;!?()[\]{}\/·—–-]/g, "")].length;
}

// 按字体逐字宽度 + 英文整词不拆 + 中文避头尾标点 + 显式换行(\n / <a:br>)逐行排版
function layoutParagraphLines(para, fontScale, availWidthEmu) {
  const pp = para.properties;
  const baseFontHpt =
    pp?.fontSize ??
    para.endParaRPr?.fontSize ??
    para.runs.find((r) => r.properties?.fontSize)?.properties?.fontSize ??
    TXT_DEFAULT_FONT;

  const glyphs = [];
  for (let ri = 0; ri < para.runs.length; ri++) {
    const run = para.runs[ri];
    if (run.type === "br") {
      glyphs.push({ br: true });
      continue;
    }
    const text = String(run.text ?? "");
    if (!text) continue;
    const rp = run.properties;
    const fontPt = ((rp?.fontSize ?? baseFontHpt) * fontScale) / 100;
    const bold = Boolean(rp?.bold ?? pp?.bold);
    const spacingPt = (rp?.spacing ?? pp?.spacing ?? 0) / 100;
    const latinFont = rp?.latinFont ?? pp?.latinFont ?? "PingFang SC";
    const eaFont = rp?.eastAsianFont ?? pp?.eastAsianFont ?? latinFont;
    for (const ch of text) {
      if (ch === "\n") {
        glyphs.push({ br: true });
        continue;
      }
      if (ch === "\r") continue;
      const code = ch.codePointAt(0) || 0;
      const useFont = isCjkOrFullwidth(code) ? eaFont : latinFont;
      glyphs.push({
        ch,
        isSpace: ch === " " || ch === "\t",
        isAsciiWord: /[A-Za-z0-9._%+-]/.test(ch),
        w: charWidthEmu(ch, useFont, bold, fontPt, spacingPt),
      });
    }
  }

  const rawTokens = [];
  let i = 0;
  while (i < glyphs.length) {
    const g = glyphs[i];
    if (g.br) {
      rawTokens.push({ type: "br", text: "", w: 0, glyphs: [] });
      i++;
      continue;
    }
    if (g.isSpace) {
      let w = 0, t = "", gs = [];
      while (i < glyphs.length && !glyphs[i].br && glyphs[i].isSpace) {
        w += glyphs[i].w; t += glyphs[i].ch; gs.push(glyphs[i]); i++;
      }
      rawTokens.push({ type: "space", text: t, w, glyphs: gs });
      continue;
    }
    if (g.isAsciiWord) {
      let w = 0, t = "", gs = [];
      while (i < glyphs.length && !glyphs[i].br && glyphs[i].isAsciiWord) {
        w += glyphs[i].w; t += glyphs[i].ch; gs.push(glyphs[i]); i++;
      }
      rawTokens.push({ type: "word", text: t, w, glyphs: gs });
      continue;
    }
    rawTokens.push({ type: "char", text: g.ch, w: g.w, glyphs: [g] });
    i++;
  }

  const tokens = [];
  for (const tok of rawTokens) {
    if (tok.type === "char" && NO_LINE_START.has(tok.text) && tokens.length > 0) {
      const prev = tokens[tokens.length - 1];
      if (prev.type !== "br" && prev.type !== "space") {
        prev.text += tok.text;
        prev.w += tok.w;
        prev.glyphs.push(...tok.glyphs);
        continue;
      }
    }
    tokens.push({ ...tok, glyphs: [...tok.glyphs] });
  }
  for (let ti = tokens.length - 2; ti >= 0; ti--) {
    const tok = tokens[ti];
    if (tok.type === "char" && NO_LINE_END.has(tok.text)) {
      const next = tokens[ti + 1];
      if (next && next.type !== "br" && next.type !== "space") {
        next.text = tok.text + next.text;
        next.w += tok.w;
        next.glyphs = [...tok.glyphs, ...next.glyphs];
        tokens.splice(ti, 1);
      }
    }
  }

  const lines = [];
  let cur = { text: "", w: 0, glyphs: [], explicitBreakBefore: false };
  let pendingSpace = null;

  for (const tok of tokens) {
    if (tok.type === "br") {
      lines.push(cur);
      cur = { text: "", w: 0, glyphs: [], explicitBreakBefore: true };
      pendingSpace = null;
      continue;
    }
    if (tok.type === "space") {
      if (cur.glyphs.length > 0) {
        pendingSpace = pendingSpace
          ? { text: pendingSpace.text + tok.text, w: pendingSpace.w + tok.w, glyphs: [...pendingSpace.glyphs, ...tok.glyphs] }
          : tok;
      }
      continue;
    }
    const spaceW = pendingSpace ? pendingSpace.w : 0;
    if (availWidthEmu > 0 && cur.w > 0 && cur.w + spaceW + tok.w > availWidthEmu) {
      lines.push(cur);
      cur = { text: "", w: 0, glyphs: [], explicitBreakBefore: false };
      pendingSpace = null;
    }
    if (pendingSpace) {
      cur.text += pendingSpace.text;
      cur.w += pendingSpace.w;
      cur.glyphs.push(...pendingSpace.glyphs);
      pendingSpace = null;
    }
    if (availWidthEmu > 0 && cur.w === 0 && tok.w > availWidthEmu && tok.glyphs.length > 1) {
      for (const g of tok.glyphs) {
        if (cur.w > 0 && cur.w + g.w > availWidthEmu) {
          lines.push(cur);
          cur = { text: "", w: 0, glyphs: [], explicitBreakBefore: false };
        }
        cur.text += g.ch;
        cur.w += g.w;
        cur.glyphs.push(g);
      }
    } else {
      cur.text += tok.text;
      cur.w += tok.w;
      cur.glyphs.push(...tok.glyphs);
    }
  }
  if (cur.glyphs.length > 0 || lines.length === 0) lines.push(cur);
  const maxLineW = lines.reduce((m, l) => Math.max(m, l.w), 0);
  return { lines, baseFontHpt, maxLineW };
}

function measureTextBody(body, availWidthEmu) {
  const fontScale = (body.properties?.fontScale ?? 100000) / 100000;
  const noWrap = body.properties?.wrap === "none";
  const wrapWidthEmu = noWrap ? 0 : availWidthEmu;
  let totalH = 0;
  let maxRenderW = 0;
  const orphanIssues = [];

  for (let i = 0; i < body.paragraphs.length; i++) {
    const para = body.paragraphs[i];
    const pp = para.properties;
    const { lines, baseFontHpt, maxLineW } = layoutParagraphLines(para, fontScale, wrapWidthEmu);
    if (maxLineW > maxRenderW) maxRenderW = maxLineW;
    const baseFontEmu = ((baseFontHpt * fontScale) / 100) * EMU;
    const lh = pp?.lineSpacing;
    let lineHeightEmu;
    if (lh?.type === "pct") {
      lineHeightEmu = baseFontEmu * ((1.25 * lh.val) / 100000);
    } else if (lh?.type === "pts") {
      lineHeightEmu = (lh.val / 100) * EMU;
    } else {
      lineHeightEmu = baseFontEmu * 1.25;
    }

    totalH += lines.length * lineHeightEmu;
    if (i > 0 && pp?.spaceBefore?.type === "pts") {
      totalH += (pp.spaceBefore.val / 100) * EMU;
    }
    if (pp?.spaceAfter?.type === "pts") {
      totalH += (pp.spaceAfter.val / 100) * EMU;
    }

    // 检查每个逻辑行段（被 \n / <a:br> 切开的段各自独立看最后一行是否因自动折行掉下 1~2 个孤字）
    let segStart = 0;
    while (segStart < lines.length) {
      let segEnd = segStart + 1;
      while (segEnd < lines.length && !lines[segEnd].explicitBreakBefore) segEnd++;
      if (segEnd - segStart >= 2) {
        const tail = lines[segEnd - 1];
        const prev = lines[segEnd - 2];
        const tailCount = countVisibleNonPunctChars(tail.text);
        if (tailCount > 0 && tailCount <= ORPHAN_CHAR_LIMIT) {
          orphanIssues.push({
            prevLine: prev.text,
            tailLine: tail.text,
            tailCount,
          });
        }
      }
      segStart = segEnd;
    }
  }
  return { totalH, maxRenderW, orphanIssues };
}

function hasAlpha(fill) {
  if (!fill || fill.type !== "solid" || !fill.color?.transforms) return false;
  return fill.color.transforms.some((t) => t.type === "alpha" && t.val < 100000);
}

const buf = await readFile(resolve(input));
const result = await lint(buf);
const pkg = await PptxPackage.open(buf);
const pres = await readPresentation(pkg);

result.issues = result.issues.filter(
  (issue) => issue.rule !== "text-overflow" && issue.rule !== "text-overlap"
);

const { cx: slideW, cy: slideH } = pres.slideSize;

for (let i = 0; i < pres.slides.length; i++) {
  const slideNum = i + 1;
  const drawables = pres.slides[i].drawables;
  let slideCharCount = 0;
  const textRects = [];
  const cardBounds = [];

  for (const d of drawables) {
    if (d.drawableType === "graphicFrame" && d.tableData) {
      result.issues.push({
        rule: "native-table-prohibited",
        severity: "error",
        slide: slideNum,
        element: d.name || `table #${d.id}`,
        message: "Native slide.addTable() causes row-height collapse and CJK garbling in QuickLook",
        suggestion: "Use rect shapes + slide.addText() instead of slide.addTable()",
      });
    }
    if (d.drawableType === "sp" && hasAlpha(d.fill)) {
      result.issues.push({
        rule: "semi-transparent-fill",
        severity: "error",
        slide: slideNum,
        element: d.name || `shape #${d.id}`,
        message: "Semi-transparent shape fill triggers QuickLook PDF fallback and cross-slide bleed",
        suggestion: "Use opaque 6-digit hex colors without transparency",
      });
    }

    if (d.bounds && d.drawableType === "sp") {
      const plain = extractPlainText(d.textBody);
      const hasFill = d.fill && d.fill.type !== "none";
      if (!plain && hasFill && d.bounds.cx > 80 * EMU && d.bounds.cy > 35 * EMU && d.bounds.cx < slideW - 20 * EMU) {
        cardBounds.push(d.bounds);
      }
      if (plain) {
        slideCharCount += plain.replace(/\s+/g, "").length;
        const name = d.name || `shape #${d.id}`;
        const snippet = plain.replace(/\s+/g, " ").slice(0, 24);
        const geom = d.geometry?.preset ?? "rect";
        const tb = shapeTextBox(d.bounds, geom, d.geometry?.adjustValues);
        const bp = d.textBody.properties;
        const lIns = bp?.lIns ?? TXT_L_INS;
        const rIns = bp?.rIns ?? TXT_R_INS;
        const tIns = bp?.tIns ?? TXT_T_INS;
        const bIns = bp?.bIns ?? TXT_B_INS;
        const availW = Math.max(0, tb.cx - lIns - rIns);
        const availH = Math.max(0, tb.cy - tIns - bIns);
        const { totalH: estH, maxRenderW, orphanIssues } = measureTextBody(d.textBody, availW);

        for (const oi of orphanIssues) {
          result.issues.push({
            rule: "orphan-line-wrap",
            severity: "warn",
            slide: slideNum,
            element: `${name} "${snippet}"`,
            message: `Auto-wrapped tail line leaves ${oi.tailCount} char(s): "${oi.prevLine}" / "${oi.tailLine}"`,
            suggestion: "精简文案一行放下，或在语义边界手动换行（\\n），或适当加宽文本框",
          });
        }

        if (estH > availH) {
          const overflowPx = Math.trunc((estH - availH) / EMU);
          if (overflowPx >= 5) {
            result.issues.push({
              rule: "text-overflow",
              severity: "error",
              slide: slideNum,
              element: `${name} "${snippet}"`,
              message: `Text overflows its text box by ~${overflowPx}px (box height ${Math.trunc(availH / EMU)}px, needed ~${Math.trunc(estH / EMU)}px)`,
              suggestion: "考虑拆页（放不下就拆页），或调大文本框高度 / 精简文案",
            });
          }
        }

        const effectiveW = bp?.wrap === "none" ? Math.max(availW, maxRenderW) : availW;
        const textL = tb.x + lIns;
        const textT = tb.y + tIns;
        const textR = textL + effectiveW;
        const textB = textT + Math.max(availH, estH);
        const startsInside = textL < slideW && textT < slideH && textR > 0 && textB > 0;
        const extendsOut = textR > slideW || textB > slideH || textL < 0 || textT < 0;
        if (startsInside && extendsOut) {
          result.issues.push({
            rule: "text-overflow",
            severity: "error",
            slide: slideNum,
            element: `${name} "${snippet}"`,
            message: "Text extends beyond slide boundaries — content will be cut off",
            suggestion: "考虑拆页（放不下就拆页），或调整文本框位置与尺寸使其留在画布内",
          });
        }

        const anchor = bp?.anchor ?? "t";
        let renderY = textT;
        if (anchor === "ctr" && estH < availH) renderY = textT + (availH - estH) / 2;
        else if (anchor === "b" && estH < availH) renderY = textT + availH - estH;

        textRects.push({
          x: textL,
          y: renderY,
          w: effectiveW,
          boxW: availW,
          h: Math.max(estH, 0),
          name: `${name} "${snippet}"`,
        });
      }
    }
  }

  for (const tr of textRects) {
    for (const c of cardBounds) {
      if (
        tr.x >= c.x - 4 * EMU &&
        tr.x + tr.boxW <= c.x + c.cx + 12 * EMU &&
        tr.y >= c.y - 4 * EMU &&
        tr.y < c.y + c.cy
      ) {
        const spillBottomPx = Math.trunc((tr.y + tr.h - (c.y + c.cy)) / EMU);
        const spillRightPx = Math.trunc((tr.x + tr.w - (c.x + c.cx)) / EMU);
        if (spillBottomPx >= 4) {
          result.issues.push({
            rule: "card-text-overflow",
            severity: "error",
            slide: slideNum,
            element: tr.name,
            message: `Text spills out of enclosing card bottom by ~${spillBottomPx}px`,
            suggestion: "考虑拆页（放不下就拆页），或调高卡片高度 / 精简文案",
          });
          break;
        }
        if (spillRightPx >= 4) {
          result.issues.push({
            rule: "card-text-overflow",
            severity: "error",
            slide: slideNum,
            element: tr.name,
            message: `Unwrapped text spills out of enclosing card right edge by ~${spillRightPx}px`,
            suggestion: "开启自动换行，或精简文案 / 加宽卡片",
          });
          break;
        }
      }
    }
  }

  const minOverlap = 5 * EMU;
  for (let a = 0; a < textRects.length; a++) {
    for (let b = a + 1; b < textRects.length; b++) {
      const ra = textRects[a];
      const rb = textRects[b];
      const ox = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
      const oy = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
      if (ox > minOverlap && oy > minOverlap) {
        const overlapPx = `${Math.trunc(ox / EMU)}x${Math.trunc(oy / EMU)}`;
        result.issues.push({
          rule: "text-overlap",
          severity: "error",
          slide: slideNum,
          message: `Text in (${ra.name}) overlaps with (${rb.name}) by ~${overlapPx}px`,
          suggestion: "考虑拆页（放不下就拆页），或拉开文本框间距 / 调大上方文本框高度",
        });
      }
    }
  }

  if (slideCharCount > SLIDE_CHAR_WARN_LIMIT) {
    result.issues.push({
      rule: "slide-char-limit",
      severity: "warn",
      slide: slideNum,
      message: `Slide has ${slideCharCount} characters (recommended <= ${SLIDE_CHAR_WARN_LIMIT} characters)`,
      suggestion: "单页文字较多，考虑拆页（放不下就拆页）或精简文案",
    });
  }
}

for (const issue of result.issues) {
  if (
    issue.rule === "geometry-forces-pdf" ||
    issue.rule === "rotation-forces-pdf" ||
    issue.rule === "opaque-pdf-block"
  ) {
    issue.severity = "error";
  }
}

result.issues.sort((a, b) => a.slide - b.slide);
result.summary.errors = result.issues.filter((x) => x.severity === "error").length;
result.summary.warnings = result.issues.filter((x) => x.severity === "warn").length;
result.summary.info = result.issues.filter((x) => x.severity === "info").length;

console.log(formatIssues(result));
if (result.summary.errors > 0 || result.summary.warnings > 0) {
  process.exit(1);
}
