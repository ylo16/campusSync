#!/usr/bin/env bash
# One-time setup so GitHub Actions can deploy to Cloud Run WITHOUT a downloaded key file.
# Uses Workload Identity Federation: GitHub proves who it is, and Google trusts only
# this repository. Run it once in Google Cloud Shell:
#   bash deploy/setup-github-deploy.sh
set -euo pipefail

PROJECT="${PROJECT:-campussync-516323}"
REPO="${REPO:-ylo16/campusSync}"
POOL="github-pool"
PROVIDER="github-provider"
SA_NAME="github-deployer"
SA="${SA_NAME}@${PROJECT}.iam.gserviceaccount.com"

gcloud config set project "$PROJECT" >/dev/null
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

gcloud services enable iamcredentials.googleapis.com iam.googleapis.com sts.googleapis.com \
  run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_NAME" --display-name="GitHub Actions deployer"

# Roles the deploy needs: deploy to Cloud Run, build from source, push images, act as the runtime account.
for ROLE in roles/run.admin roles/cloudbuild.builds.editor roles/artifactregistry.writer \
            roles/storage.admin roles/iam.serviceAccountUser roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:${SA}" --role="$ROLE" --condition=None >/dev/null
done

gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"

gcloud iam workload-identity-pools providers describe "$PROVIDER" --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location=global --workload-identity-pool="$POOL" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='${REPO}'"

# Only workflows from this one repository may impersonate the deployer account.
gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/attribute.repository/${REPO}" >/dev/null

PROVIDER_NAME="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVIDER}"
echo
echo "Setup finished. In GitHub, open the repo > Settings > Secrets and variables > Actions > Variables tab,"
echo "and add these three REPOSITORY VARIABLES (they are not secrets):"
echo
echo "  GCP_PROJECT_ID                  = ${PROJECT}"
echo "  GCP_SERVICE_ACCOUNT             = ${SA}"
echo "  GCP_WORKLOAD_IDENTITY_PROVIDER  = ${PROVIDER_NAME}"
