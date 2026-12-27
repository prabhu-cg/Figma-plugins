#!/usr/bin/env bash
# Syncs this directory into the DesignLens/ subfolder of the prabhu-cg/Figma-plugins
# monorepo and pushes. That repo mixes several unrelated plugins on one branch, so a
# plain `git push` from here isn't possible (it would try to overwrite everything else
# on main with just this folder) — this script keeps a persistent clone of the monorepo
# and copies this project (minus node_modules and local junk) into its DesignLens/ subfolder each run.
#
# Builds and includes dist/ (unlike this script's original version, which excluded it):
# DesignLens gets loaded on machines that can't run npm via "Download ZIP" of the
# monorepo, so the monorepo copy needs a pre-built dist/code.js + dist/ui.html.
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MONOREPO_DIR="${DESIGNLENS_MONOREPO_DIR:-$HOME/Documents/Personal/.designlens-monorepo}"
# Pass --dry-run to preview the sync without committing or pushing:
#   npm run publish:monorepo -- --dry-run
DRY_RUN=0
if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=1
  shift
fi
COMMIT_MESSAGE="${1:-Update DesignLens}"

if [ ! -d "$MONOREPO_DIR/.git" ]; then
  echo "Monorepo clone not found at $MONOREPO_DIR — clone it first:"
  echo "  git clone git@github.com:prabhu-cg/Figma-plugins.git $MONOREPO_DIR"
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
  --exclude '.DS_Store' \
  --exclude '*.log' \
  "$SOURCE_DIR/" "$MONOREPO_DIR/DesignLens/"

if [ "$DRY_RUN" = 1 ]; then
  echo "Dry run — nothing committed or pushed."
  exit 0
fi

git add DesignLens

if git diff --cached --quiet; then
  echo "Nothing changed — DesignLens/ in the monorepo already matches this directory."
  exit 0
fi

git -c user.name="prc" -c user.email="prabhu_cg@proton.me" commit -m "$COMMIT_MESSAGE"
git push origin main

echo "Published to https://github.com/prabhu-cg/Figma-plugins/tree/main/DesignLens"
