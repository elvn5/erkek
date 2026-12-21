#!/usr/bin/env bash
# Runs ON THE SERVER (called by GitHub Actions over SSH).
# Usage: IMAGE_TAG=v1.2.3 REGISTRY=ghcr.io/org/repo [GHCR_USER=.. GHCR_TOKEN=..] [ADMIN_PASSWORD=..] [PRE_BACKUP=1] ./deploy.sh
set -euo pipefail

cd "$(dirname "$0")"

: "${IMAGE_TAG:?IMAGE_TAG is required}"
: "${REGISTRY:?REGISTRY is required}"

if [[ ! -f .env ]]; then
  echo "ERROR: $(pwd)/.env is missing. Create it from .env.example first." >&2
  exit 1
fi

# ADMIN_PASSWORD (the ADMIN_PASSWORD environment secret in GitHub) replaces the one in .env; the API
# applies it to the admin account on start. Rewritten in place so .env keeps its owner and mode.
if [[ -n "${ADMIN_PASSWORD:-}" ]]; then
  if [[ "$ADMIN_PASSWORD" == *"'"* ]]; then
    echo "ERROR: ADMIN_PASSWORD must not contain a single quote (')." >&2
    exit 1
  fi
  updated="$(grep -v '^ADMIN_PASSWORD=' .env || true)"
  printf "%s\nADMIN_PASSWORD='%s'\n" "$updated" "$ADMIN_PASSWORD" > .env
  echo "==> ADMIN_PASSWORD updated in .env"
fi

# The release file pins image versions; .env keeps secrets. Later --env-file wins.
cat > .release <<EOF
REGISTRY=${REGISTRY}
IMAGE_TAG=${IMAGE_TAG}
EOF

compose() { docker compose --env-file .env --env-file .release "$@"; }

if [[ -n "${GHCR_TOKEN:-}" ]]; then
  echo "${GHCR_TOKEN}" | docker login ghcr.io -u "${GHCR_USER:-github}" --password-stdin
fi

mkdir -p backups

echo "==> Pulling ${REGISTRY}:${IMAGE_TAG}"
compose pull --quiet

if [[ "${PRE_BACKUP:-0}" == "1" ]] && compose ps --status running --services | grep -qx backup; then
  echo "==> Pre-deploy database backup"
  compose exec -T backup /usr/local/bin/backup.sh
fi

echo "==> Starting services"
compose up -d --remove-orphans --wait --wait-timeout 180

echo "==> Status"
compose ps

docker image prune -f >/dev/null
if [[ -n "${GHCR_TOKEN:-}" ]]; then docker logout ghcr.io >/dev/null || true; fi
echo "==> Deployed ${IMAGE_TAG}"
