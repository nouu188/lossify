#!/usr/bin/env bash
# The contracts/ folder is the original; the backend and the frontend each get a copy.
# Usage: scripts/sync-contracts.sh          -> copy canonical contracts into both packages
#        scripts/sync-contracts.sh --check  -> exit 1 if any copy differs (run in CI / before commit)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/contracts"
TARGETS=("$ROOT/backend/src/contracts" "$ROOT/frontend/src/contracts")
FILES=(ai.ts api.ts constants.ts language.ts links.ts logic.ts page-policy.ts problem-words.ts problems.ts)
status=0
for dir in "${TARGETS[@]}"; do
  mkdir -p "$dir"
  for f in "${FILES[@]}"; do
    if [[ "${1:-}" == "--check" ]]; then
      if ! cmp -s "$SRC/$f" "$dir/$f"; then echo "DIFFERS: $dir/$f"; status=1; fi
    else
      cp "$SRC/$f" "$dir/$f"
    fi
  done
done
# The test files run only in the frontend Vitest suite.
for f in links.test.ts logic.test.ts problems.test.ts; do
  if [[ "${1:-}" == "--check" ]]; then
    cmp -s "$SRC/$f" "$ROOT/frontend/src/contracts/$f" || { echo "DIFFERS: frontend/src/contracts/$f"; status=1; }
  else
    cp "$SRC/$f" "$ROOT/frontend/src/contracts/$f"
  fi
done
[[ "${1:-}" == "--check" ]] && [[ $status -eq 0 ]] && echo "contracts in sync"
exit $status
