#!/usr/bin/env node
import path from 'node:path';
import { inspectRegistry } from './lib.mjs';

const root = path.resolve(process.argv[2] ?? 'skills');
try {
  const result = await inspectRegistry(root);
  process.stdout.write(JSON.stringify({
    ok: true,
    skillCount: result.slugs.length,
    fileCount: result.files.length,
    totalBytes: result.totalBytes,
    archiveBytes: result.archiveBytes,
    manifestSha256: result.manifestSha256,
  }, null, 2) + '\n');
} catch (error) {
  process.stderr.write(`Registry validation failed: ${error.message}\n`);
  process.exitCode = 1;
}
