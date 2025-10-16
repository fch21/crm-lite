# Welcome to your CDK TypeScript project

This is a blank project for CDK development with TypeScript.

The `cdk.json` file tells the CDK Toolkit how to execute your app.

## Useful commands

* `npm run build`   compile typescript to js
* `npm run watch`   watch for changes and compile
* `npm run test`    perform the jest unit tests
* `npx cdk deploy`  deploy this stack to your default AWS account/region
* `npx cdk diff`    compare deployed stack with current state
* `npx cdk synth`   emits the synthesized CloudFormation template

## Auth: Hosted UI and Test User

Follow these steps to create a test user, obtain an `id_token` via Hosted UI, and call protected endpoints.

### 1) Fetch Outputs (HostedUIDomain, UserPoolId, UserPoolClientId, ApiUrl)

```bash
REGION=sa-east-1
HOSTED_UI=$(aws cloudformation list-exports --region $REGION --query "Exports[?Name=='OutputsStack:HostedUIDomain'].Value" --output text)
USER_POOL_ID=$(aws cloudformation list-exports --region $REGION --query "Exports[?Name=='OutputsStack:UserPoolId'].Value" --output text)
USER_POOL_CLIENT_ID=$(aws cloudformation list-exports --region $REGION --query "Exports[?Name=='OutputsStack:UserPoolClientId'].Value" --output text)
API_URL=$(aws cloudformation list-exports --region $REGION --query "Exports[?Name=='OutputsStack:ApiUrl'].Value" --output text)
echo "HOSTED_UI=$HOSTED_UI"
echo "USER_POOL_ID=$USER_POOL_ID"
echo "USER_POOL_CLIENT_ID=$USER_POOL_CLIENT_ID"
echo "API_URL=$API_URL"
```

### 2) Create a test user (via CLI)

```bash
EMAIL="tester@example.com"
PASSWORD="P@ssw0rd123!" # adjust to your password policy

# Create the user without sending an email (SUPPRESS)
aws cognito-idp admin-create-user \
  --region $REGION \
  --user-pool-id "$USER_POOL_ID" \
  --username "$EMAIL" \
  --message-action SUPPRESS

# Set a permanent password
aws cognito-idp admin-set-user-password \
  --region $REGION \
  --user-pool-id "$USER_POOL_ID" \
  --username "$EMAIL" \
  --password "$PASSWORD" \
  --permanent
```

### 3) Get `id_token` using Hosted UI (implicit flow)

Open in your browser (substitute variables as needed):

```bash
echo "$HOSTED_UI/oauth2/authorize?client_id=$USER_POOL_CLIENT_ID&redirect_uri=http://localhost:5173/callback&response_type=token&scope=openid%20email%20profile"
```

Log in with the user you created. You will be redirected to `http://localhost:5173/callback#id_token=...`. Copy the `id_token` value from the URL fragment.

### 4) Call the protected API (example: POST /contacts)

```bash
ID_TOKEN="<paste-your-id_token-here>"

curl -i -X POST "$API_URL/contacts" \
  -H "Authorization: Bearer $ID_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{
    "contactId": "c1",
    "name": "Alice Example",
    "email": "alice@example.com",
    "phone": "+55 11 99999-1111",
    "tags": ["vip", "br"]
  }'
```

Expected: `201 Created` with a body containing `contactId` and `requestId`.

