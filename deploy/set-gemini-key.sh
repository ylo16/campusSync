#!/usr/bin/env bash
# Stores your free Gemini API key in Secret Manager and gives it to the backend service.
# Run once in Cloud Shell:  bash deploy/set-gemini-key.sh
# The key is typed at a hidden prompt, never put in the repo or in GitHub.
set -euo pipefail
PROJECT="${PROJECT:-campussync-516323}"
REGION="${REGION:-us-central1}"
gcloud config set project "$PROJECT" >/dev/null
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
RUN_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

read -r -s -p "Paste your Gemini API key (hidden): " KEY; echo
KEY=$(printf '%s' "$KEY" | tr -d '[:space:]')
if [ -z "$KEY" ]; then
  echo "Nothing was pasted. Nothing was changed. Run the script again and paste the key with Ctrl+Shift+V (Cmd+V on a Mac), then press Enter."
  exit 1
fi
if gcloud secrets describe campussync-gemini-key >/dev/null 2>&1; then
  printf '%s' "$KEY" | gcloud secrets versions add campussync-gemini-key --data-file=- >/dev/null
else
  printf '%s' "$KEY" | gcloud secrets create campussync-gemini-key --data-file=- >/dev/null
fi
unset KEY
gcloud secrets add-iam-policy-binding campussync-gemini-key \
  --member="serviceAccount:${RUN_SA}" --role=roles/secretmanager.secretAccessor >/dev/null

gcloud run services update campussync-backend --region "$REGION" \
  --update-secrets "GEMINI_API_KEY=campussync-gemini-key:latest"
echo "Done. AI syllabus import is now enabled on the live backend."
