# Repository maintenance

## Directory layout

- `skills/<slug>/SKILL.md`: entry file for each Skill; supporting references, palettes, or scripts live under `skills/<slug>/`.
- Only Skill directories are allowed directly under `skills/`. Slugs match `^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$`.
- Symbolic links and non-regular files are rejected across `skills/`.

## Frontmatter rules

Every `skills/<slug>/SKILL.md` starts with a YAML mapping containing:

- `title`: non-empty human-readable title.
- `name`: non-empty string equal to `<slug>`.
- `description`: non-empty string describing when to load the Skill.

Optional `metadata` is a YAML mapping of string keys to quoted string values:

- Nest `nia-*` keys under `metadata`, never at frontmatter top level.
- Allowed `nia-*` keys are `nia-defer` and `nia-trigger` only.
- `nia-defer` accepts `"true"` or `"false"` as quoted strings (not YAML booleans).
- `nia-defer: "true"` requires non-empty comma-separated terms in `nia-trigger`.
- Setting `nia-trigger` without `nia-defer: "true"` is rejected.

## Size and manifest invariants

- `SKILL.md` <= 512 KiB; single file <= 5 MiB; relative path <= 1,024 UTF-8 bytes.
- Total files under `skills/` <= 10,000; POSIX pax tar archive size (`archiveBytes`) <= 50 MiB.
- `computeManifest` hashes regular files in UTF-8 bytewise path order (`<sha256>  <relative-path>\n`); do not change digest semantics without updating `scripts/vectors.test.mjs`.

## Validation

Run before committing:

```sh
npm ci --ignore-scripts
npm test
npm run validate
git diff --check
```
