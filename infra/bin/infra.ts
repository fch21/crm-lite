#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { AuthStack } from '../lib/auth-stack';
import { ApiStack } from '../lib/api-stack';
import { OutputsStack } from '../lib/outputs-stack';
import { DataStack } from '../lib/data-stack';
import { StorageStack } from '../lib/storage-stack';
import { WebStack } from '../lib/web-stack';

const app = new cdk.App();

// Deploy environment can be pinned or inferred from CLI defaults
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

// 1) AuthStack: Cognito User Pool, Client (PKCE) and Hosted UI domain
const auth = new AuthStack(app, 'AuthStack', {
  env,
  // Optionally override domainPrefix via context or env if needed
  domainPrefix: app.node.tryGetContext('cognitoDomainPrefix'),
});

// 2) DataStack: DynamoDB table for CRM entities and indexes
const data = new DataStack(app, 'DataStack', { env });

// 3) StorageStack: S3 bucket for direct uploads and file storage
const storage = new StorageStack(app, 'StorageStack', { env });

// 4) ApiStack: API Gateway REST with Cognito authorizer protecting GET /health
const api = new ApiStack(app, 'ApiStack', {
  env,
  userPool: auth.userPool,
  table: data.table,
  bucket: storage.bucket,
});

// 5) OutputsStack: Export useful outputs for consumers
new OutputsStack(app, 'OutputsStack', {
  env,
  userPool: auth.userPool,
  userPoolClientId: auth.userPoolClient.userPoolClientId,
  hostedUiDomain: auth.hostedUiDomain,
  apiUrl: api.apiUrl,
  table: data.table,
  bucket: storage.bucket,
});

// 6) WebStack: Host the Flutter Web app on S3 (MVP hosting)
// Provide runtime config to the web app (will be uploaded as config.json alongside the build)
new WebStack(app, 'WebStack', { env });