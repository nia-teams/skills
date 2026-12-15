import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';

export const SKILL_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const MAX_SKILL_MD_BYTES = 512 * 1024;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES = 10_000;
export const MAX_PATH_BYTES = 1024;
export const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;

const TAR_BLOCK_BYTES = 512;
const TAR_RECORD_BYTES = 10 * 1024;
const DEFER_KEY = 'nia-defer';
const TRIGGER_KEY = 'nia-trigger';
const NIA_KEY_RE = /^nia[-_]/i;

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function compareUtf8Bytes(left, right) {
  return Buffer.compare(Buffer.from(left), Buffer.from(right));
}

function normalizeRelativePath(root, absolutePath) {
  const relative = path.relative(root, absolutePath).split(path.sep).join('/');
  if (!relative || relative.startsWith('../') || path.isAbsolute(relative) || relative.includes('\0')) {
    throw new Error(`Unsafe registry path: ${absolutePath}`);
  }
  return relative;
}

export async function walkFiles(root) {
  const files = [];
  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => compareUtf8Bytes(a.name, b.name));
    for (const entry of entries) {
      const absolute = path.join(dir, entry.name);
      const stat = await lstat(absolute);
      const relative = normalizeRelativePath(root, absolute);
      if (stat.isSymbolicLink()) throw new Error(`Symbolic links are forbidden: ${relative}`);
      if (stat.isDirectory()) {
        await walk(absolute);
      } else if (stat.isFile()) {
        files.push({ absolute, relative, size: stat.size, mode: stat.mode & 0o777 });
      } else {
        throw new Error(`Non-regular registry entry is forbidden: ${relative}`);
      }
    }
  }
  await walk(root);
  return files;
}

export function parseSkillFrontmatter(content, skillPath) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error(`${skillPath} must start with YAML frontmatter`);
  let data;
  try {
    data = YAML.parse(match[1]);
  } catch (error) {
    throw new Error(`${skillPath} has invalid YAML frontmatter: ${error.message}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`${skillPath} frontmatter must be a YAML mapping`);
  }
  return data;
}

/**
 * Bytes a pax extended header adds for one path.
 *
 * A ustar header field holds 100 bytes of ASCII, so anything longer or
 * non-ASCII moves into a preceding extended header carrying `path=`. Its record
 * is `"<len> path=<value>\n"` where `<len>` counts itself, so the length is a
 * fixed point rather than a simple sum.
 */
function paxHeaderBytes(relative) {
  const value = Buffer.from(`path=${relative}\n`, 'utf8').length;
  if (Buffer.byteLength(relative, 'utf8') === relative.length && relative.length <= 100) return 0;
  let length = value + 1;
  for (;;) {
    const next = String(length).length + 1 + value;
    if (next === length) break;
    length = next;
  }
  return TAR_BLOCK_BYTES + Math.ceil(length / TAR_BLOCK_BYTES) * TAR_BLOCK_BYTES;
}

/**
 * Size of a POSIX pax tar stream for these files.
 *
 * Packaging limits the archive, not just raw content, so content-only
 * accounting accepts trees that exceed the archive ceiling. Every member costs
 * one 512-byte header plus block-padded content, long or non-ASCII paths add a
 * pax extended header, the stream ends with two empty blocks, and the stream is
 * padded to a 10 KiB record.
 */
export function archiveBytes(files) {
  let total = TAR_BLOCK_BYTES * 2;
  for (const file of files) {
    total += paxHeaderBytes(file.relative);
    total += TAR_BLOCK_BYTES + Math.ceil(file.size / TAR_BLOCK_BYTES) * TAR_BLOCK_BYTES;
  }
  return Math.ceil(total / TAR_RECORD_BYTES) * TAR_RECORD_BYTES;
}

/**
 * Check the `nia-*` runtime keys Nia Teams reads out of Skill frontmatter.
 *
 * A wrong key name, a wrong nesting level or a YAML boolean instead of a string
 * passes YAML parsing and then silently never triggers at runtime, so these are
 * rejected here.
 */
export function validateSkillMetadata(frontmatter, skillPath) {
  for (const key of Object.keys(frontmatter)) {
    if (NIA_KEY_RE.test(key)) {
      throw new Error(`${skillPath} must nest ${key} under metadata, not at frontmatter top level`);
    }
  }

  const metadata = frontmatter.metadata;
  if (metadata === undefined || metadata === null) return;
  if (typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new Error(`${skillPath} metadata must be a YAML mapping of string keys to string values`);
  }

  for (const [key, value] of Object.entries(metadata)) {
    if (typeof value !== 'string') {
      throw new Error(`${skillPath} metadata.${key} must be a quoted string, got ${Array.isArray(value) ? 'a list' : typeof value}`);
    }
    if (NIA_KEY_RE.test(key) && key !== DEFER_KEY && key !== TRIGGER_KEY) {
      throw new Error(`${skillPath} has unknown Nia metadata key ${key}; use ${DEFER_KEY} or ${TRIGGER_KEY}`);
    }
  }

  const defer = metadata[DEFER_KEY];
  const trigger = metadata[TRIGGER_KEY];
  if (defer !== undefined && defer !== 'true' && defer !== 'false') {
    throw new Error(`${skillPath} metadata.${DEFER_KEY} must be "true" or "false", got ${JSON.stringify(defer)}`);
  }
  if (defer === 'true') {
    const terms = (trigger ?? '').split(',').map((term) => term.trim()).filter(Boolean);
    if (terms.length === 0) {
      throw new Error(`${skillPath} defers injection and therefore requires comma-separated ${TRIGGER_KEY} terms`);
    }
  } else if (trigger !== undefined) {
    throw new Error(`${skillPath} sets ${TRIGGER_KEY} without ${DEFER_KEY}: "true", so the terms are never used`);
  }
}

/**
 * Hash a Skill tree deterministically by relative paths and content bytes.
 *
 * Separate from `inspectRegistry` because the manifest protocol is tested
 * without authoring rules mixed in. The manifest describes what a tree
 * contains; slug syntax, frontmatter and size limits describe what this
 * repository is allowed to contain. Test vectors exercise the former directly.
 */
export async function computeManifest(root) {
  const rootStat = await lstat(root).catch(() => null);
  if (!rootStat?.isDirectory()) throw new Error(`Skill tree root does not exist: ${root}`);

  const files = await walkFiles(root);
  let totalBytes = 0;
  const manifestLines = [];
  for (const file of files) {
    const content = await readFile(file.absolute);
    totalBytes += file.size;
    manifestLines.push(`${sha256(content)}  ${file.relative}`);
  }
  const manifest = `${manifestLines.join('\n')}\n`;
  return { files, totalBytes, manifest, manifestSha256: sha256(Buffer.from(manifest)) };
}

export async function inspectRegistry(root) {
  const rootStat = await lstat(root).catch(() => null);
  if (!rootStat?.isDirectory()) throw new Error(`Registry root does not exist: ${root}`);

  const topEntries = await readdir(root, { withFileTypes: true });
  topEntries.sort((a, b) => compareUtf8Bytes(a.name, b.name));
  if (topEntries.length === 0) throw new Error('Registry must contain at least one Skill');

  const slugs = [];
  for (const entry of topEntries) {
    if (!entry.isDirectory()) throw new Error(`Only Skill directories are allowed at registry root: ${entry.name}`);
    if (!SKILL_SLUG_RE.test(entry.name)) throw new Error(`Invalid Skill slug: ${entry.name}`);
    slugs.push(entry.name);
  }

  const { files, totalBytes, manifest, manifestSha256 } = await computeManifest(root);
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) throw new Error(`File exceeds ${MAX_FILE_BYTES} bytes: ${file.relative}`);
    const pathBytes = Buffer.byteLength(file.relative, 'utf8');
    if (pathBytes > MAX_PATH_BYTES) {
      throw new Error(`Path exceeds ${MAX_PATH_BYTES} bytes (${pathBytes}): ${file.relative}`);
    }
  }
  if (files.length > MAX_FILES) throw new Error(`Registry exceeds ${MAX_FILES} files (${files.length})`);
  const archiveSize = archiveBytes(files);
  if (archiveSize > MAX_ARCHIVE_BYTES) {
    throw new Error(`Publish archive would exceed ${MAX_ARCHIVE_BYTES} bytes (${archiveSize})`);
  }

  for (const slug of slugs) {
    const relative = `${slug}/SKILL.md`;
    const file = files.find((candidate) => candidate.relative === relative);
    if (!file) throw new Error(`Skill is missing SKILL.md: ${slug}`);
    if (file.size > MAX_SKILL_MD_BYTES) throw new Error(`${relative} exceeds ${MAX_SKILL_MD_BYTES} bytes`);
    const content = await readFile(file.absolute, 'utf8');
    const frontmatter = parseSkillFrontmatter(content, relative);
    const name = typeof frontmatter.name === 'string' ? frontmatter.name.trim() : '';
    const title = typeof frontmatter.title === 'string' ? frontmatter.title.trim() : '';
    const description = typeof frontmatter.description === 'string' ? frontmatter.description.trim() : '';
    if (!name) throw new Error(`${relative} requires a non-empty name equal to its directory slug`);
    if (!title) throw new Error(`${relative} requires a non-empty title`);
    if (name !== slug) throw new Error(`${relative} name must equal directory slug ${slug}`);
    if (!description) throw new Error(`${relative} requires a non-empty string description`);
    validateSkillMetadata(frontmatter, relative);
  }

  return { slugs, files, totalBytes, archiveBytes: archiveSize, manifest, manifestSha256 };
}
