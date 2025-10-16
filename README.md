# CRM‑Lite (AWS CDK + Flutter Web)

This repository contains a small CRM built on:
- Cognito (Hosted UI) for authentication
- API Gateway + Lambda (Node.js 20) for REST
- DynamoDB (single‑table) for data
- S3 (private) with presigned URLs for uploads/downloads
- Flutter Web (GoRouter + Riverpod) as the MVP frontend

All source code comments are in English.

## Prerequisites
- Node.js and pnpm
- AWS CLI configured; CDK bootstrapped in your account/region:
  ```bash
  npx aws-cdk@latest bootstrap aws://<ACCOUNT>/<REGION>
  ```
- Flutter SDK and Chrome

## Install
```bash
pnpm install
```

## Root scripts (DX)
- `pnpm infra:synth` → generate CloudFormation locally (no changes in AWS)
- `pnpm infra:diff` → show the plan of changes
- `pnpm infra:deploy` → deploy all stacks
- `pnpm app:run:web` → run Flutter Web on Chrome at port 5173

## Deploy
```bash
pnpm infra:synth
pnpm infra:diff
pnpm infra:deploy
```
Grab outputs:
- Auth: `HostedUIDomain`, `UserPoolClientId`
- API: `ApiUrl`

## Configure the app
Edit `app/crm_lite_app/assets/config.example.json` with your values:
```json
{
  "apiUrl": "https://xxx.execute-api.<region>.amazonaws.com/prod",
  "clientId": "<UserPoolClientId>",
  "hostedUi": "https://<your-domain>.auth.<region>.amazoncognito.com"
}
```

## Run the app
```bash
pnpm app:run:web
```
Click “Login (Hosted UI)”, authenticate, and the app will store the `id_token` in sessionStorage.

## Quick API tests
Export vars:
```bash
export API_URL="https://xxx.execute-api.<region>.amazonaws.com/prod"
export ID_TOKEN="<your_id_token>"
```

### Health
```bash
curl -s "$API_URL/health" -H "Authorization: Bearer $ID_TOKEN"
```

### Contacts (create → list → get → update → delete)
```bash
curl -s -X POST "$API_URL/contacts" -H "Authorization: Bearer $ID_TOKEN" -H "Content-Type: application/json" \
  --data '{"contactId":"c1","name":"Alice","email":"alice@example.com"}'
```

### Deals (filters by stage/status; update requires both stage and status)
```bash
curl -s -X POST "$API_URL/deals" -H "Authorization: Bearer $ID_TOKEN" -H "Content-Type: application/json" \
  --data '{"title":"First Deal","stage":"qualified","status":"open"}'
```

### Files (presign → PUT to S3 → metadata → list → presign GET)
```bash
PRESIGN=$(curl -s -X POST "$API_URL/uploads/presign" -H "Authorization: Bearer $ID_TOKEN" -H "Content-Type: application/json" --data '{"contentType":"text/plain"}')
URL=$(echo "$PRESIGN" | jq -r .url)
KEY=$(echo "$PRESIGN" | jq -r .key)
echo hello >/tmp/hello.txt && curl -s -X PUT "$URL" -H "Content-Type: text/plain" --data-binary @/tmp/hello.txt
curl -s -X POST "$API_URL/files" -H "Authorization: Bearer $ID_TOKEN" -H "Content-Type: application/json" \
  --data "{\"key\":\"$KEY\",\"filename\":\"hello.txt\",\"contentType\":\"text/plain\"}"
curl -s "$API_URL/files" -H "Authorization: Bearer $ID_TOKEN"
curl -s "$API_URL/files/presign?key=$KEY" -H "Authorization: Bearer $ID_TOKEN"
```

### Activities
```bash
curl -s "$API_URL/activities" -H "Authorization: Bearer $ID_TOKEN"
```

### Config (optional)
```bash
curl -s "$API_URL/config" -H "Authorization: Bearer $ID_TOKEN"
```

## Troubleshooting
- **401 Unauthorized**: `id_token` expired/missing; login again.
- **API CORS**: API Gateway returns CORS headers for 2xx/4xx/5xx; ensure `apiUrl` has no trailing slash.
- **S3 CORS (PUT)**: bucket has a CORS rule for presigned PUT; restrict origins in production.
- **S3 AccessDenied on presign‑GET**: Lambda needs `s3:GetObject` and limited `s3:ListBucket` with prefix `org/*`.
- **go_router assertions**: `/callback` is processed before router init; do not force `initialLocation`.

## License
MIT
