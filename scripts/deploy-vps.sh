#!/usr/bin/env bash
set -euo pipefail

BRANCH="${DEPLOY_BRANCH:-main}"
API_HEALTH_URL="${API_HEALTH_URL:-http://127.0.0.1:4000/api/v1/health}"
WEB_HEALTH_URL="${WEB_HEALTH_URL:-http://127.0.0.1:3000}"

echo "==> Deploying RacketPalHub from origin/${BRANCH}..."

git fetch origin "${BRANCH}" --prune
git checkout "${BRANCH}"
git reset --hard "origin/${BRANCH}"

echo "==> Installing dependencies..."
npm ci

echo "==> Building shared, api, and web workspaces..."
NUXT_TELEMETRY_DISABLED=1 npm run build

echo "==> Running PostgreSQL migrations..."
npm run db:migrate

echo "==> Reloading PM2 processes..."
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "==> Verifying API health (${API_HEALTH_URL})..."
for i in $(seq 1 15); do
  if curl -fsS "${API_HEALTH_URL}" >/dev/null 2>&1; then
    echo "API is healthy!"
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "ERROR: API failed health check after 15 attempts." >&2
    pm2 logs racketpal-api --lines 40 --nostream || true
    exit 1
  fi
  sleep 2
done

echo "==> Verifying Web health (${WEB_HEALTH_URL})..."
for i in $(seq 1 15); do
  if curl -fsS -o /dev/null "${WEB_HEALTH_URL}"; then
    echo "Web app is healthy!"
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "ERROR: Web app failed health check after 15 attempts." >&2
    pm2 logs racketpal-web --lines 40 --nostream || true
    exit 1
  fi
  sleep 2
done

echo "==> Deployment complete!"
pm2 status
