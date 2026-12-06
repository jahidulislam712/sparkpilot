#!/usr/bin/env bash
# Smoke test for the API Docker image. Runs the same in CI and locally.
# Usage: bash scripts/smoke-api.sh <image>
set -euo pipefail

image="${1:?usage: smoke-api.sh <image>}"
id="$$"
network="smoke-net-${id}"
db="smoke-db-${id}"
api="smoke-api-${id}"

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "--- API container logs ---"
    docker logs "$api" 2>&1 | tail -n 100 || true
  fi
  docker rm -f "$api" "$db" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

wait_for() {
  local description="$1"
  shift
  for _ in $(seq 1 30); do
    if "$@" >/dev/null; then
      echo "ok: ${description}"
      return 0
    fi
    sleep 2
  done
  echo "timeout: ${description}" >&2
  return 1
}

api_is_live() {
  if [ "$(docker inspect -f '{{.State.Running}}' "$api")" != "true" ]; then
    echo "API container exited" >&2
    exit 1
  fi
  curl --fail --silent "http://127.0.0.1:${port}/health/live"
}

api_is_ready() {
  curl --fail --silent "http://127.0.0.1:${port}/health/ready"
}

# 1. Native modules must load inside the production image (Alpine, --no-optional).
#    If your password library is not "argon2", change the import below.
docker run --rm --entrypoint node "$image" -e "
  import('argon2')
    .then(async (mod) => {
      const argon2 = mod.default ?? mod;
      const hash = await argon2.hash('smoke-test');
      if (!(await argon2.verify(hash, 'smoke-test'))) process.exit(1);
      console.log('ok: argon2 native module works in the image');
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
"

# 2. Start a real database and the API on the same Docker network.
docker network create "$network" >/dev/null

docker run --detach --name "$db" --network "$network" \
  --env POSTGRES_USER=sparkpilot \
  --env POSTGRES_PASSWORD=sparkpilot \
  --env POSTGRES_DB=sparkpilot \
  pgvector/pgvector:0.8.2-pg18 >/dev/null

wait_for "database accepts connections" \
  docker exec "$db" pg_isready -U sparkpilot -d sparkpilot

docker run --detach --name "$api" --network "$network" \
  --publish "127.0.0.1::3000" \
  --env "DATABASE_URL=postgresql://sparkpilot:sparkpilot@${db}:5432/sparkpilot" \
  --env JWT_SECRET=local-smoke-only-secret-with-at-least-32-chars \
  --env EMAIL_MODE=smtp \
  --env SMTP_HOST=127.0.0.1 \
  --env SMTP_PORT=1025 \
  --env SMTP_SECURE=false \
  --env SMTP_FROM=no-reply@sparkpilot.local \
  "$image" >/dev/null

port="$(docker port "$api" 3000/tcp | head -n 1 | sed 's/.*://')"
echo "API published on 127.0.0.1:${port}"

# 3. Liveness (process is up) and readiness (database reachable).
wait_for "API is live" api_is_live
wait_for "API is ready (database reachable)" api_is_ready

echo "Smoke test passed"