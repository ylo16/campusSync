#!/usr/bin/env bash
# Safe deploy used by GitHub Actions (also runnable by hand after `gcloud auth login`).
# For each service: deploy the new revision with NO traffic, test it on a private tagged URL,
# and only then send it traffic. If the live check fails afterwards, traffic goes back to the
# previous revision. Broken code never replaces a working version.
set -euo pipefail

REGION="${REGION:-us-central1}"
TAG="candidate"

service_url() { gcloud run services describe "$1" --region "$REGION" --format='value(status.url)'; }
ready_revision() { gcloud run services describe "$1" --region "$REGION" --format='value(status.latestReadyRevisionName)'; }

# Prints the tagged URL for a service URL such as https://name-hash-uc.a.run.app
tagged_url() { echo "https://${TAG}---${1#https://}"; }

wait_for() { # url, expected body substring (optional)
  local url="$1" expect="${2:-}" body code
  for _ in $(seq 1 15); do
    body=$(curl -s -m 20 -w '\n%{http_code}' "$url" || true)
    code=$(echo "$body" | tail -n1)
    if [ "$code" = "200" ] && { [ -z "$expect" ] || echo "$body" | grep -q "$expect"; }; then return 0; fi
    sleep 4
  done
  return 1
}

deploy_service() { # name, source dir, health path, expected substring
  local name="$1" src="$2" path="$3" expect="$4" previous url
  previous=$(ready_revision "$name" || true)
  echo "== Deploying $name (previous revision: ${previous:-none})"

  gcloud run deploy "$name" --source "$src" --region "$REGION" --quiet --no-traffic --tag "$TAG"
  url=$(service_url "$name")

  echo "== Testing the new revision privately at $(tagged_url "$url")${path}"
  if ! wait_for "$(tagged_url "$url")${path}" "$expect"; then
    echo "::error::New $name revision failed its health check. It never received traffic; the live app is unchanged."
    gcloud run services update-traffic "$name" --region "$REGION" --remove-tags "$TAG" --quiet || true
    exit 1
  fi

  echo "== Sending traffic to the new revision"
  gcloud run services update-traffic "$name" --region "$REGION" --to-latest --quiet
  gcloud run services update-traffic "$name" --region "$REGION" --remove-tags "$TAG" --quiet || true

  if ! wait_for "${url}${path}" "$expect"; then
    echo "::error::Live check failed after release. Rolling $name back to ${previous:-<none>}."
    if [ -n "$previous" ]; then
      gcloud run services update-traffic "$name" --region "$REGION" --to-revisions "${previous}=100" --quiet
    fi
    exit 1
  fi
  echo "== $name is live and healthy"
}

deploy_service campussync-backend backend /api/health '"db":"up"'
# The frontend check goes through nginx to the backend, so it proves the two services work together.
deploy_service campussync-frontend frontend /api/health '"db":"up"'

echo "Deployed: $(service_url campussync-frontend)"
