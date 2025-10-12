#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { AuthStack } from '../lib/auth-stack';
import { ApiStack } from '../lib/api-stack';
import { OutputsStack } from '../lib/outputs-stack';
import { DataStack } from '../lib/data-stack';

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

// 3) ApiStack: API Gateway REST with Cognito authorizer protecting GET /health
const api = new ApiStack(app, 'ApiStack', {
  env,
  userPool: auth.userPool,
  table: data.table,
});

// 4) OutputsStack: Export useful outputs for consumers
new OutputsStack(app, 'OutputsStack', {
  env,
  userPool: auth.userPool,
  userPoolClientId: auth.userPoolClient.userPoolClientId,
  hostedUiDomain: auth.hostedUiDomain,
  apiUrl: api.apiUrl,
  table: data.table,
});