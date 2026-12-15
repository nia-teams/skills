import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { MAX_ARCHIVE_BYTES, MAX_FILES, archiveBytes, inspectRegistry, walkFiles } from './lib.mjs';

function skillMd(metadata = '') {
  return `---\ntitle: Research\nname: research\ndescription: Verify facts.\n${metadata}---\n\n# Research\n`;
}

async function fixture(content = skillMd()) {
  const root = await mkdtemp(path.join(tmpdir(), 'nia-skills-limits-'));
  await mkdir(path.join(root, 'research'));
  await writeFile(path.join(root, 'research', 'SKILL.md'), content);
  return root;
}

async function withFixture(content, body) {
  const root = await fixture(content);
  try {
    await body(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('accepts a well formed deferred Skill', async () => {
  await withFixture(skillMd('metadata:\n  nia-defer: "true"\n  nia-trigger: "ppt, slides"\n'), async (root) => {
    const result = await inspectRegistry(root);
    assert.equal(result.slugs.length, 1);
  });
});

test('rejects a YAML boolean where the runtime reads a string', async () => {
  await withFixture(skillMd('metadata:\n  nia-defer: true\n  nia-trigger: "ppt"\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /metadata\.nia-defer must be a quoted string, got boolean/);
  });
});

test('rejects a trigger list where the runtime reads comma separated terms', async () => {
  await withFixture(skillMd('metadata:\n  nia-defer: "true"\n  nia-trigger:\n    - ppt\n    - slides\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /metadata\.nia-trigger must be a quoted string, got a list/);
  });
});

test('rejects a misspelled Nia metadata key', async () => {
  await withFixture(skillMd('metadata:\n  nia_defer: "true"\n  nia_trigger: "ppt"\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /unknown Nia metadata key nia_defer/);
  });
});

test('rejects Nia keys placed at frontmatter top level', async () => {
  await withFixture(skillMd('nia-defer: "true"\nnia-trigger: "ppt"\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /must nest nia-defer under metadata/);
  });
});

test('rejects a defer value outside true and false', async () => {
  await withFixture(skillMd('metadata:\n  nia-defer: "yes"\n  nia-trigger: "ppt"\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /metadata\.nia-defer must be "true" or "false"/);
  });
});

test('rejects deferred injection without trigger terms', async () => {
  await withFixture(skillMd('metadata:\n  nia-defer: "true"\n  nia-trigger: " , "\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /requires comma-separated nia-trigger terms/);
  });
});

test('rejects trigger terms that nothing defers', async () => {
  await withFixture(skillMd('metadata:\n  nia-trigger: "ppt"\n'), async (root) => {
    await assert.rejects(inspectRegistry(root), /sets nia-trigger without nia-defer: "true"/);
  });
});

test('accepts non Nia metadata keys with string values', async () => {
  await withFixture(skillMd('metadata:\n  author: infra\n'), async (root) => {
    const result = await inspectRegistry(root);
    assert.equal(result.slugs.length, 1);
  });
});

test('rejects a path the publisher would refuse', async () => {
  await withFixture(undefined, async (root) => {
    const segment = 'nested-resource-directory';
    const deep = path.join(root, 'research', ...Array.from({ length: 40 }, () => segment));
    await mkdir(deep, { recursive: true });
    await writeFile(path.join(deep, 'asset.md'), 'x');
    await assert.rejects(inspectRegistry(root), /Path exceeds 1024 bytes/);
  });
});

test('rejects more files than the publisher accepts', async () => {
  await withFixture(undefined, async (root) => {
    const assets = path.join(root, 'research', 'assets');
    await mkdir(assets);
    await Promise.all(
      Array.from({ length: MAX_FILES }, (_, index) => writeFile(path.join(assets, `f${index}.md`), 'x')),
    );
    await assert.rejects(inspectRegistry(root), new RegExp(`exceeds ${MAX_FILES} files \\(${MAX_FILES + 1}\\)`));
  });
});

test('rejects a tree whose archive would exceed the publish limit while its content fits', async () => {
  await withFixture(undefined, async (root) => {
    const assets = path.join(root, 'research', 'assets');
    await mkdir(assets);
    const count = 3600;
    const body = 'x'.repeat(14_000);
    await Promise.all(
      Array.from({ length: count }, (_, index) => writeFile(path.join(assets, `f${index}.md`), body)),
    );
    const files = await walkFiles(root);
    const contentBytes = files.reduce((total, file) => total + file.size, 0);
    assert.ok(contentBytes < MAX_ARCHIVE_BYTES, 'content alone must stay under the limit for this case to matter');
    assert.ok(archiveBytes(files) > MAX_ARCHIVE_BYTES, 'archive framing must push this tree over the limit');
    await assert.rejects(inspectRegistry(root), /Publish archive would exceed 52428800 bytes/);
  });
});
