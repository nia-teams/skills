import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inspectRegistry } from './lib.mjs';

async function fixture(skillMd = '---\ntitle: Research\nname: research\ndescription: Verify facts.\n---\n\n# Research\n') {
  const root = await mkdtemp(path.join(tmpdir(), 'nia-skills-'));
  await mkdir(path.join(root, 'research'));
  await writeFile(path.join(root, 'research', 'SKILL.md'), skillMd);
  return root;
}

test('uses bytewise path order matching LC_ALL=C sha256 manifests', async () => {
  const root = await fixture();
  try {
    await writeFile(path.join(root, 'research', 'z.txt'), 'z');
    await writeFile(path.join(root, 'research', 'A.txt'), 'A');
    const result = await inspectRegistry(root);
    assert.deepEqual(result.manifest.trim().split('\n').map((line) => line.split('  ')[1]), [
      'research/A.txt', 'research/SKILL.md', 'research/z.txt',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('builds a stable sorted content manifest', async () => {
  const root = await fixture();
  try {
    await writeFile(path.join(root, 'research', 'z.txt'), 'z');
    await writeFile(path.join(root, 'research', 'a.txt'), 'a');
    const first = await inspectRegistry(root);
    const second = await inspectRegistry(root);
    assert.equal(first.manifestSha256, second.manifestSha256);
    assert.deepEqual(first.manifest.trim().split('\n').map((line) => line.split('  ')[1]), [
      'research/SKILL.md', 'research/a.txt', 'research/z.txt',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects title-only frontmatter without the canonical name', async () => {
  const root = await fixture('---\ntitle: Research\ndescription: Verify facts.\n---\n');
  try {
    await assert.rejects(inspectRegistry(root), /requires a non-empty name/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects a frontmatter name that differs from the directory slug', async () => {
  const root = await fixture('---\ntitle: Research\nname: other\ndescription: Verify facts.\n---\n');
  try {
    await assert.rejects(inspectRegistry(root), /name must equal directory slug/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects symbolic links anywhere in the tree', async () => {
  const root = await fixture();
  try {
    await symlink('SKILL.md', path.join(root, 'research', 'linked.md'));
    await assert.rejects(inspectRegistry(root), /Symbolic links are forbidden/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
