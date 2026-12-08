#!/usr/bin/env bash
# Turns on password reset emails. Run once in Cloud Shell:  bash deploy/set-mail.sh
# You need a Gmail account with 2-Step Verification on, and an "app password" for it
# (https://myaccount.google.com/apppasswords). The app password is typed at a hidden prompt.
set -euo pipefail
PROJECT="${PROJECT:-campussync-516323}"
REGION="${REGION:-us-central1}"
gcloud config set project "$PROJECT" >/dev/null
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
RUN_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
FRONTEND_URL=$(gcloud run services describe campussync-frontend --region "$REGION" --format='value(status.url)')

read -r -p "Gmail address that will send the emails: " MAIL_USER
read -r -s -p "Gmail app password (hidden): " PASS; echo
PASS=$(printf '%s' "$PASS" | tr -d ' ')
if [ -z "$PASS" ]; then
  echo "Nothing was pasted. Nothing was changed. Run the script again and paste the app password with Ctrl+Shift+V (Cmd+V on a Mac), then press Enter."
  exit 1
fi
if gcloud secrets describe campussync-mail-password >/dev/null 2>&1; then
  printf '%s' "$PASS" | gcloud secrets versions add campussync-mail-password --data-file=- >/dev/null
else
  printf '%s' "$PASS" | gcloud secrets create campussync-mail-password --data-file=- >/dev/null
fi
unset PASS
gcloud secrets add-iam-policy-binding campussync-mail-password \
  --member="serviceAccount:${RUN_SA}" --role=roles/secretmanager.secretAccessor >/dev/null

gcloud run services update campussync-backend --region "$REGION" \
  --update-env-vars "MAIL_USER=${MAIL_USER},APP_URL=${FRONTEND_URL}" \
  --update-secrets "MAIL_PASSWORD=campussync-mail-password:latest"
echo "Done. Password reset emails are now enabled."
