#!/usr/bin/env bash
# Выкатить свежий main из GitHub:  ~/ashen/bin/ashen-update
# Новая версия собирается рядом, работающий сайт в это время не трогается.
# Если она не отвечает, автоматически возвращается предыдущая.
set -euo pipefail

ROOT=${ASHEN_ROOT:-$HOME/ashen}
PORT=${ASHEN_PORT:-30200}
export NVM_DIR=$HOME/.nvm
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"
export PATH="$HOME/.bun/bin:$PATH"

exec 9>"$ROOT/.update.lock"
flock -n 9 || { echo "✗ обновление уже идёт" >&2; exit 1; }

git -C "$ROOT/repo.git" fetch -q origin +main:main
sha=$(git -C "$ROOT/repo.git" rev-parse --short=10 main)
rel="$ROOT/releases/$(date +%Y%m%d-%H%M%S)-$sha"
prev=$(readlink -f "$ROOT/current" 2>/dev/null || true)

echo "▸ Собираю версию $sha"
mkdir -p "$rel"
trap 'rm -rf "$rel"' ERR
git -C "$ROOT/repo.git" archive main | tar -x -C "$rel"
ln -s "$ROOT/shared/.env" "$rel/.env"
(
  cd "$rel"
  bun install --frozen-lockfile
  # схема БД (добавляет недостающее, ничего не удаляет)
  bun x prisma db push --skip-generate
  NODE_OPTIONS=--max-old-space-size=1536 bun run build:standalone
)
# секреты процесс получает из shared/.env, копия внутри сборки не нужна
rm -f "$rel/.next/standalone/.env"
trap - ERR

switch() {
  ln -sfn "$1" "$ROOT/current.new" && mv -T "$ROOT/current.new" "$ROOT/current"
  pm2 startOrRestart "$ROOT/ecosystem.config.cjs" --update-env >/dev/null
}
healthy() {
  for _ in $(seq 40); do
    sleep 1
    curl -fsS -o /dev/null --max-time 10 "http://127.0.0.1:$PORT/api/stats?system=DND" 2>/dev/null && return 0
  done
  return 1
}

switch "$rel"
if healthy; then
  pm2 save >/dev/null
  echo "✓ Версия $sha работает"
  # храним три последние версии
  ls -1d "$ROOT"/releases/*/ | sort | head -n -3 | xargs -r rm -rf
else
  echo "✗ Версия $sha не отвечает. Последние строки лога:" >&2
  pm2 logs ashen-archive --lines 20 --nostream >&2 || true
  if [ -n "$prev" ] && [ -d "$prev" ]; then
    switch "$prev"
    rm -rf "$rel"
    echo "↩ Возвращена предыдущая версия" >&2
  fi
  exit 1
fi
