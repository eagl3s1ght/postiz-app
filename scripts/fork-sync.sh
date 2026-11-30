#!/usr/bin/env bash
# FORK: sync this fork with upstream Postiz (gitroomhq/postiz-app).
# Usage: ./scripts/fork-sync.sh [rebase|merge]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

MODE="${1:-rebase}"
UPSTREAM_URL="https://github.com/gitroomhq/postiz-app.git"

if ! git remote get-url upstream >/dev/null 2>&1; then
  echo "Adding upstream remote: $UPSTREAM_URL"
  git remote add upstream "$UPSTREAM_URL"
fi

echo "Fetching upstream..."
git fetch upstream

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
DEFAULT_BASE="main"

if [[ "$CURRENT_BRANCH" == "HEAD" ]]; then
  echo "Detached HEAD; checkout a branch first." >&2
  exit 1
fi

echo "Conflict surface (touched upstream files) — see FORK.md:"
echo "  - libraries/nestjs-libraries/src/integrations/social/facebook.provider.ts"
echo "  - libraries/nestjs-libraries/src/database/prisma/posts/posts.service.ts"
echo "  - apps/backend/src/api/api.module.ts"
echo "  - apps/frontend/src/components/layout/top.menu.tsx"
echo "  - libraries/react-shared-libraries/src/helpers/variable.context.tsx"
echo "  - apps/frontend/src/app/(app)/layout.tsx"
echo "  - apps/frontend/src/app/(extension)/layout.tsx"
echo "  - apps/frontend/src/app/(provider)/layout.tsx"
echo "  - .env.example"
echo "  - package.json (test:fork script only)"

if [[ "$MODE" == "merge" ]]; then
  echo "Merging upstream/$DEFAULT_BASE into $CURRENT_BRANCH..."
  git merge "upstream/$DEFAULT_BASE" -m "chore(fork): merge upstream/$DEFAULT_BASE"
else
  echo "Rebasing $CURRENT_BRANCH onto upstream/$DEFAULT_BASE..."
  git rebase "upstream/$DEFAULT_BASE"
fi

echo "Running fork unit tests..."
if command -v pnpm >/dev/null 2>&1; then
  pnpm exec jest --config jest.fork.config.ts --runInBand || {
    echo "Tests failed. Resolve conflicts/failures, then re-run." >&2
    exit 1
  }
else
  echo "pnpm not found; skip tests."
fi

echo "Fork sync complete."
