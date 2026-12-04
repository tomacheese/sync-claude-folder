# sync-claude-folder

A CLI tool that syncs the `dot_claude` source in a dotfiles repository to `~/.claude` and `~/.claude-work`, following chezmoi-like naming conversion rules.

## Background

- Materializes `~/repos/dotfiles/home/dot_claude` (chezmoi source) into `~/.claude`.
- Also syncs the same content to `~/.claude-work` (used with a separate account), while protecting auth/runtime data.
- Does not use chezmoi itself; this tool performs chezmoi naming conversion (a subset: `dot_`, `private_`, `executable_`, `readonly_`, `exact_`, `literal_`, `symlink_`) and JSON transforms (`remove`/`set`/`merge`).

## Setup

```bash
cp config.example.json config.json
# Edit config.json to match your environment
pnpm install
```

## Usage

### sync

Calculates a sync plan (create/update/delete/skip) for each stage defined in `config.json`. Defaults to dry-run (plan display only); files are written only when `--apply` is specified.

```bash
# Show plan for all stages (dry-run)
pnpm sync

# Specific stage only
pnpm sync -- --stage dotfiles-to-claude

# Apply changes
pnpm sync -- --apply

# Use a different config
pnpm sync -- --config ./config.json --apply
```

Before writing or deleting, existing files are backed up to `~/.sync-claude-backup/<timestamp>/<stage.name>/<relPath>` (default; override with `--backup-root`). All stages in a single run share one `<timestamp>`, and each stage has its own subdirectory. An existing backup is never overwritten: if the backup destination already exists, the run aborts with `Backup destination already exists` before the file is modified.

Destination paths must be canonical relative paths: empty, `.` and `..` components, absolute paths, and backslash separators are rejected before glob matching. Parent directories below the destination root must not be symlinks, even when they point inside the root. These checks run during planning and again before each change is applied. The configured destination root itself may be a symlink, and leaf symlinks can still be backed up, replaced, or deleted without following their targets. Checks do not provide atomic protection against concurrent filesystem changes.

### File modes and `symlink_` sources

With `chezmoiNaming`, `private_`, `readonly_` and `executable_` set the dest file mode: `executable_` starts from `0755` (otherwise `0644`), `private_` clears group/other bits, and `readonly_` clears write bits (for example `private_executable_` gives `0700`, `private_` `0600`, `readonly_` `0444`). Files without these attributes keep the default mode. A file whose content is identical but whose mode differs is planned as `update` (reason `mode differs`; not checked on Windows).

A `symlink_` source must itself be a symbolic link. chezmoi's convention of a regular file holding the link target is not supported: a managed regular file named `symlink_*` aborts planning with `must be a symbolic link`.

## config.json

Copy `config.example.json` to `config.json` and edit to match your environment. `config.json` is gitignored because it contains machine-specific paths.

- `stages[].name`: stage identifier used by `--stage` and as the backup subdirectory. It must match `^[A-Za-z0-9_][A-Za-z0-9._-]*$` and be unique within the config
- `stages[].source` / `dest`: source/destination directories (`~` expansion supported). The source must exist and be readable; missing source entries abort planning instead of being treated as an empty source. A missing destination is allowed.
- `chezmoiNaming`: whether to convert source names from chezmoi naming to real names
- `mirror`: whether to delete real-name files inside `managed` that no longer exist in source
- `managed`: real-name globs to sync and mirror
- `ignore`: globs to ignore on the source side (evaluated against pre-conversion source names)
- `protected`: globs always excluded from create/update/delete on the dest side. Replacing a destination directory with a file or symlink aborts planning if any existing descendant matches a protected glob, including directories and symlinks.
- `transforms`: `remove`/`set`/`merge` operations applied to JSON files. Unknown ops and ops with missing or mistyped fields (`pointer`, `value`) are rejected when the config is loaded.

See [`config.schema.json`](./config.schema.json) for the full schema.

## Development

```bash
pnpm lint   # prettier + eslint + tsc
pnpm fix    # prettier + eslint --fix
pnpm test   # jest (with coverage)
```
