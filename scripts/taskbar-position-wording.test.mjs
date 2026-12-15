import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const GUIDE_PATH = new URL('../skills/nia-teams-guide/SKILL.md', import.meta.url);
const LEGACY_TASKBAR_POSITION = /顶部任务栏|上方卡片|TaskBar 上|TaskBar 点|在 TaskBar/;

describe('Nia Teams TaskBar position wording', () => {
  it('anchors confirmation cards at 下方 without legacy position guidance', async () => {
    const guide = await readFile(GUIDE_PATH, 'utf8');

    assert.match(guide, /确认卡片/);
    assert.match(guide, /来源聊天下方会产生确认卡/);
    assert.match(guide, /下方是否有待处理卡片/);
    assert.doesNotMatch(guide, LEGACY_TASKBAR_POSITION);
  });
});
