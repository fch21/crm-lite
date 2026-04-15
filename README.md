# CRM-Lite

A serverless CRM built entirely on AWS managed services, deployed with CDK infrastructure-as-code. Contacts, deals, file uploads, and activity tracking — all running on Lambda with zero standing infrastructure.

## Features

- **Contacts** — CRUD with email and metadata
- **Deals** — Pipeline tracking with stage/status filtering
- **File uploads** — S3 presigned URLs for secure upload/download
- **Activity log** — Tracks all actions across the system
- **Authentication** — Cognito Hosted UI with token-based API access

## Architecture

```
infra/lib/           # 7 CDK stacks
├── auth-stack       # Cognito User Pool + Hosted UI
├── api-stack        # API Gateway + Lambda integration
├── data-stack       # DynamoDB (single-table design)
├── storage-stack    # S3 bucket + CORS
├── web-stack        # Frontend hosting
├── outputs-stack    # CloudFormation exports
└── infra-stack      # Base networking

infra/lambda/        # Lambda handlers (Node.js 20)
api/src/             # Shared API logic
app/crm_lite_app/    # Flutter Web frontend (GoRouter + Riverpod)
```

All infrastructure is defined in TypeScript CDK — a single `pnpm infra:deploy` provisions everything.

## Setup

```bash
pnpm install
pnpm infra:deploy

# Configure frontend with your Cognito/API values
cp app/crm_lite_app/assets/config.example.json app/crm_lite_app/assets/config.json

pnpm app:run:web
```

Requires Node.js, pnpm, AWS CLI configured, CDK bootstrapped, and Flutter SDK.

## Tech Stack

- **Infrastructure:** AWS CDK (TypeScript), CloudFormation
- **Backend:** API Gateway, Lambda (Node.js 20), DynamoDB, S3, Cognito
- **Frontend:** Flutter Web, GoRouter, Riverpod
