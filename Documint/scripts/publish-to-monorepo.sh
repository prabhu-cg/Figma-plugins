#!/usr/bin/env bash
# Syncs this directory into the Documint/ subfolder of the prabhu-cg/Figma-plugins
# monorepo and pushes. That repo mixes several unrelated plugins on main, so merging
# this branch into it directly would put these files at its root. This script keeps a
# separate clone of the monorepo and copies this project (minus node_modules and local
# files) into Documint/ each run.
#
# Builds first and includes dist/, so the plugin can be loaded from "Download ZIP"
# without running npm.
#
#   npm run publish:monorepo -- --dry-run          # preview, nothing committed
#   npm run publish:monorepo -- "Commit message"
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MONOREPO_DIR="${DOCUMINT_MONOREPO_DIR:-$HOME/Documents/Personal/.documint-monorepo}"
DRY_RUN=0
if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=1
  shift
fi
COMMIT_MESSAGE="${1:-Update Documint}"

if [ ! -d "$MONOREPO_DIR/.git" ]; then
  echo "Monorepo clone not found at $MONOREPO_DIR — clone it first:"
  echo "  git clone https://github.com/prabhu-cg/Figma-plugins.git \"$MONOREPO_DIR\""
  exit 1
fi

cd "$SOURCE_DIR"
npm run build

cd "$MONOREPO_DIR"
git checkout main
git pull --ff-only origin main

RSYNC_FLAGS=(-a --delete)
if [ "$DRY_RUN" = 1 ]; then
  RSYNC_FLAGS+=(--dry-run --itemize-changes)
fi

rsync "${RSYNC_FLAGS[@]}" \
  --exclude 'node_modules' \
  --exclude '.git' \
  --exclude '.claude' \
  --exclude '.impeccable' \
  --exclude '.env*' \
  --exclude '.DS_Store' \
  --exclude '*.log' \
  "$SOURCE_DIR/" "$MONOREPO_DIR/Documint/"

if [ "$DRY_RUN" = 1 ]; then
  echo "Dry run — nothing committed or pushed."
  exit 0
fi

git add Documint

if git diff --cached --quiet; then
  echo "Nothing changed — Documint/ in the monorepo already matches this directory."
  exit 0
fi

git commit -m "$COMMIT_MESSAGE"
git push origin main

echo "Published to https://github.com/prabhu-cg/Figma-plugins/tree/main/Documint"
