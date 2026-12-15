// Test vectors locking the deterministic Skill tree manifest protocol.
//
// Independent verifiers recompute manifests from UTF-8 relative paths and
// content bytes alone without executing repository code. Changing an expected
// digest here is a protocol change and requires updating all verifiers
// together.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { computeManifest } from './lib.mjs';

async function treeOf(files) {
  const root = await mkdtemp(path.join(tmpdir(), 'nia-manifest-vector-'));
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, content);
  }
  return root;
}

async function withTree(files, assertions) {
  const root = await treeOf(files);
  try {
    await assertions(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function paths(manifest) {
  if (manifest === '\n') return [];
  return manifest.trim().split('\n').map((line) => line.split('  ')[1]);
}

test('vector 1: single file', async () => {
  await withTree({ 'a/SKILL.md': 'x' }, async (root) => {
    const result = await computeManifest(root);
    assert.equal(
      result.manifest,
      '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881  a/SKILL.md\n',
    );
    assert.equal(
      result.manifestSha256,
      '41a5ee4081dc02cf7bd9a2a23ffa573bb49bf094ecd0b0eec7b340e8a4d20580',
    );
  });
});

test('vector 2: bytewise ordering places uppercase before lowercase', async () => {
  await withTree({
    'a/A.txt': 'A',
    'a/SKILL.md': 'x',
    'a/a.txt': 'a',
    'a/z.txt': 'z',
  }, async (root) => {
    const result = await computeManifest(root);
    assert.deepEqual(paths(result.manifest), ['a/A.txt', 'a/SKILL.md', 'a/a.txt', 'a/z.txt']);
    assert.equal(
      result.manifestSha256,
      '33ddf1f3ac9d46a2b65a13dee1f366fa528bf8383b863e27df2a89b63ef0a3e1',
    );
  });
});

test('vector 3: nested paths sort by the full relative path, not traversal order', async () => {
  await withTree({
    'a/SKILL.md': 'x',
    'a/refs/deep/1.md': '1',
    'a/refs/2.md': '2',
  }, async (root) => {
    const result = await computeManifest(root);
    assert.deepEqual(paths(result.manifest), ['a/SKILL.md', 'a/refs/2.md', 'a/refs/deep/1.md']);
    assert.equal(
      result.manifestSha256,
      'be6b07647c4d077baa7edd99f65907e36e1a45c1b95fdb16f01099db2bf36d72',
    );
  });
});

test('vector 4: a tree with no regular files hashes the single newline', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'nia-manifest-vector-'));
  try {
    const result = await computeManifest(root);
    assert.equal(result.manifest, '\n');
    assert.equal(result.files.length, 0);
    assert.equal(
      result.manifestSha256,
      '01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a symlink invalidates the tree instead of being skipped or followed', async () => {
  await withTree({ 'a/SKILL.md': 'x' }, async (root) => {
    const { symlink } = await import('node:fs/promises');
    await symlink('SKILL.md', path.join(root, 'a', 'linked.md'));
    await assert.rejects(computeManifest(root), /Symbolic links are forbidden/);
  });
});

test('manifest lines end with a single trailing newline', async () => {
  await withTree({ 'a/SKILL.md': 'x', 'a/b.txt': 'y' }, async (root) => {
    const result = await computeManifest(root);
    assert.ok(result.manifest.endsWith('\n'));
    assert.ok(!result.manifest.endsWith('\n\n'));
  });
});

test('content changes the digest while paths stay identical', async () => {
  let first;
  await withTree({ 'a/SKILL.md': 'x' }, async (root) => {
    first = (await computeManifest(root)).manifestSha256;
  });
  await withTree({ 'a/SKILL.md': 'y' }, async (root) => {
    assert.notEqual((await computeManifest(root)).manifestSha256, first);
  });
});
