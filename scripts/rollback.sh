#!/usr/bin/env bash
# Emergency rollback. Runs ON THE SERVER, in the deploy directory (e.g. /opt/erkek).
#   ./rollback.sh            # back to the version that worked before the current one
#   ./rollback.sh v1.2.0     # to a specific saved version
#   ./rollback.sh --list     # saved versions
# deploy.sh saves every successful release in releases/<tag>/: the stack definition, the Caddyfile and
# the image registry. A version is restored with its own config, not only with its own images.
# The database is NOT rolled back (see restore.sh in the backup service).
set -euo pipefail

cd "$(dirname "$0")"

history_file=releases/history
current="$(sed -n 's/^IMAGE_TAG=//p' .release 2>/dev/null || true)"

if [[ "${1:-}" == "--list" ]]; then
  echo "Current: ${current:-unknown}"
  echo "Deployed, oldest first:"
  cat "$history_file" 2>/dev/null || echo "  (none)"
  echo "Saved:"
  for d in releases/*/; do [[ -d "$d" ]] && basename "$d"; done
  exit 0
fi

exec 9> .deploy.lock
flock -n 9 || { echo "ERROR: a deploy or rollback is already running." >&2; exit 1; }

target="${1:-}"
if [[ -z "$target" ]]; then
  # The entry before the current version; if the current one never deployed successfully, the last entry.
  target="$(awk -v cur="$current" '
    { line[NR] = $0; if ($0 == cur) at = NR }
    END { i = at ? at - 1 : NR; if (i > 0) print line[i] }' "$history_file" 2>/dev/null || true)"
  [[ -n "$target" ]] || { echo "ERROR: no earlier version is saved. See ./rollback.sh --list" >&2; exit 1; }
fi
[[ "$target" =~ ^[0-9A-Za-z][0-9A-Za-z._-]*$ ]] || { echo "ERROR: bad version: $target" >&2; exit 1; }

saved="releases/$target"
for f in docker-compose.yml Caddyfile release; do
  [[ -f "$saved/$f" ]] || { echo "ERROR: $saved/$f is missing. See ./rollback.sh --list" >&2; exit 1; }
done

compose() { docker compose --env-file .env --env-file .release "$@"; }

echo "==> Rolling back: ${current:-unknown} -> $target"

# Get the images first: if one is unavailable, nothing has been changed yet.
docker compose -f "$saved/docker-compose.yml" --project-directory . --env-file .env --env-file "$saved/release" \
  pull --quiet --policy missing

# A broken release may also have broken the database or the backup service: never block on this.
echo "==> Database backup"
timeout 120 docker compose --env-file .env --env-file .release exec -T backup /usr/local/bin/backup.sh ||
  echo "WARNING: backup failed, continuing with the rollback" >&2

cp "$saved/docker-compose.yml" docker-compose.yml
cp "$saved/Caddyfile" infra/caddy/Caddyfile
cp "$saved/release" .release

echo "==> Starting services"
compose up -d --remove-orphans --wait --wait-timeout 180
# The Caddyfile is a single-file bind mount: only a new container is sure to read the restored one.
compose up -d --force-recreate --no-deps --wait --wait-timeout 60 caddy
sha256sum infra/caddy/Caddyfile | cut -d' ' -f1 > .caddyfile.sha256

touch "$history_file"
# Forget what was deployed after the target, so that the next rollback never returns to a bad version.
awk -v t="$target" '
  { line[NR] = $0; if ($0 == t) at = NR }
  END { n = at ? at : NR; for (i = 1; i <= n; i++) print line[i]; if (!at) print t }' \
  "$history_file" > "$history_file.tmp"
mv "$history_file.tmp" "$history_file"

env_value() { sed -n "s/^$1=//p" .env | tail -1 | tr -d "\"'"; }
echo "==> Checking the site"
failed=0
for url in "https://$(env_value DOMAIN)/api/v1/health" "https://$(env_value DOMAIN)/" "https://$(env_value ADMIN_DOMAIN)/"; do
  ok=0
  for _ in $(seq 12); do
    if curl -fsSL -m 10 -o /dev/null "$url" 2>/dev/null; then ok=1; break; fi
    sleep 5
  done
  if [[ "$ok" == 1 ]]; then echo "ok      $url"; else echo "FAILED  $url"; failed=1; fi
done

if [[ "$failed" == 1 ]]; then
  echo "ERROR: $target is running, but the site does not respond correctly." >&2
  compose ps
  exit 1
fi
echo "==> Rolled back to $target"
