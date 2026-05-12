---
name: sandbox-git
description: |
   Always load.
   Git commands under sandbox restrictions — some need a local temp dir for TMPDIR.
user-invocable: false
---
# Skill: Git Under Sandbox

The sandbox blocks writes to `/tmp` and `$TMPDIR`. Some git commands need a temp directory to work.

## Commands That Work Without TMPDIR

- `git status`
- `git log --oneline`
- `git add`
- `git commit`

## Commands That Need TMPDIR

- `git diff`
- `git show`
- `git log -p` (with patches)
- `git log` (non-oneline formats)

## The Pattern

```bash
mkdir -p temp && TMPDIR=$(pwd)/temp git diff ... && rm -rf temp
```

For multiple git commands in one session, create `temp/` once and clean up once at the end:

```bash
mkdir -p temp
TMPDIR=$(pwd)/temp git show abc123
TMPDIR=$(pwd)/temp git diff HEAD~3
rm -rf temp
```

When chaining in a single Bash call:

```bash
mkdir -p temp && TMPDIR=$(pwd)/temp git diff HEAD~1 ; rm -rf temp
```

Use `;` before `rm` (not `&&`) so cleanup runs even if the git command fails.
