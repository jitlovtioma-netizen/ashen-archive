#!/usr/bin/env bash
# Ежедневная копия базы (cron): ~/ashen/shared/backups/archive-ГГГГММДД.db
# Хранятся 14 последних. Картинки лежат в ~/ashen/shared/media.
set -euo pipefail
ROOT=${ASHEN_ROOT:-$HOME/ashen}
export NVM_DIR=$HOME/.nvm
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"
export PATH="$HOME/.bun/bin:$PATH"

out="$ROOT/shared/backups/archive-$(date +%Y%m%d).db"
mkdir -p "$ROOT/shared/backups"
rm -f "$out"
cd "$ROOT/current"
bun scripts/db-backup.ts "$out"
ls -1 "$ROOT"/shared/backups/archive-*.db | sort | head -n -14 | xargs -r rm -f
