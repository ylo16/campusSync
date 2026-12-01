#!/usr/bin/env bash
# Deploys CampusSync to Google Cloud Run. Run this in Google Cloud Shell from the repo root:
#   git clone https://github.com/ylo16/campusSync.git && cd campusSync && bash deploy/deploy.sh
# The database password is typed at a hidden prompt and stored in Secret Manager.
set -euo pipefail

PROJECT="${PROJECT:-campussync-516323}"
REGION="${REGION:-us-central1}"
DB_HOST="${DB_HOST:-gateway01.us-east-1.prod.aws.tidbcloud.com}"
DB_PORT="${DB_PORT:-4000}"
DB_USER="${DB_USER:-47hdabAyywV8SQS.root}"
DB_NAME="${DB_NAME:-campussync}"

gcloud config set project "$PROJECT"

echo "Enabling required Google Cloud APIs..."
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com

PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
RUN_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

# New projects' default service account often lacks the roles source deploys need
# (this caused a 403 on the build's source bucket the first time).
echo "Granting build permissions to ${RUN_SA}..."
for ROLE in roles/cloudbuild.builds.builder roles/storage.objectViewer \
            roles/artifactregistry.writer roles/logging.logWriter; do
  gcloud projects add-iam-policy-binding "$PROJECT" \
    --member="serviceAccount:${RUN_SA}" --role="$ROLE" --condition=None >/dev/null
done

make_secret() { # name, value
  if gcloud secrets describe "$1" >/dev/null 2>&1; then
    printf '%s' "$2" | gcloud secrets versions add "$1" --data-file=- >/dev/null
  else
    printf '%s' "$2" | gcloud secrets create "$1" --data-file=- >/dev/null
  fi
  gcloud secrets add-iam-policy-binding "$1" \
    --member="serviceAccount:${RUN_SA}" --role=roles/secretmanager.secretAccessor >/dev/null
}

read -r -s -p "Enter your TiDB database password (hidden): " DB_PASSWORD; echo
make_secret campussync-db-password "$DB_PASSWORD"
unset DB_PASSWORD
if ! gcloud secrets describe campussync-jwt-secret >/dev/null 2>&1; then
  make_secret campussync-jwt-secret "$(head -c 48 /dev/urandom | base64 | tr -d '\n=+/')"
fi

echo "Deploying backend..."
gcloud run deploy campussync-backend --source backend --region "$REGION" \
  --allow-unauthenticated --max-instances 2 --memory 512Mi \
  --set-env-vars "DB_HOST=${DB_HOST},DB_PORT=${DB_PORT},DB_USER=${DB_USER},DB_NAME=${DB_NAME},DB_SSL=true" \
  --set-secrets "DB_PASSWORD=campussync-db-password:latest,JWT_SECRET=campussync-jwt-secret:latest"

BACKEND_URL=$(gcloud run services describe campussync-backend --region "$REGION" --format='value(status.url)')

echo "Deploying frontend (proxies /api to ${BACKEND_URL})..."
gcloud run deploy campussync-frontend --source frontend --region "$REGION" \
  --allow-unauthenticated --max-instances 2 --memory 256Mi \
  --set-env-vars "BACKEND_URL=${BACKEND_URL},DNS_RESOLVER=169.254.169.254"

FRONTEND_URL=$(gcloud run services describe campussync-frontend --region "$REGION" --format='value(status.url)')
echo
echo "Done. Open: ${FRONTEND_URL}"
echo "Health check: ${BACKEND_URL}/api/health"
