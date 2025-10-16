import * as cdk from 'aws-cdk-lib';
import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigateway';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodeLambda from 'aws-cdk-lib/aws-lambda-nodejs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export interface ApiStackProps extends StackProps {
  /** The User Pool used to protect API routes via Cognito authorizer. */
  readonly userPool: cognito.IUserPool;
  /** DynamoDB table used by API lambdas to store CRM data. */
  readonly table: dynamodb.ITable;
  /** Optional S3 bucket for uploads; when provided, upload endpoints will be enabled. */
  readonly bucket?: import('aws-cdk-lib/aws-s3').IBucket;
}

export class ApiStack extends Stack {
  /** Expose the API URL for consumers and outputs. */
  public readonly apiUrl: string;

  /** Expose the API Gateway REST API resource. */
  public readonly restApi: apigw.RestApi;

  /** Expose the Health function for potential tests or references. */
  public readonly healthFn: lambda.Function;
  public readonly contactsCreateFn: lambda.Function;
  public readonly contactsListFn: lambda.Function;
  public readonly contactsGetFn: lambda.Function;
  public readonly contactsUpdateFn: lambda.Function;
  public readonly contactsRemoveFn: lambda.Function;
  public readonly dealsCreateFn: lambda.Function;
  public readonly dealsListFn: lambda.Function;
  public readonly dealsGetFn: lambda.Function;
  public readonly dealsUpdateFn: lambda.Function;
  public readonly dealsRemoveFn: lambda.Function;
  public readonly uploadsPresignFn?: lambda.Function;
  public readonly filesCreateFn?: lambda.Function;
  public readonly filesListFn?: lambda.Function;
  public readonly activitiesListFn?: lambda.Function;
  public readonly configGetFn?: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    // NodejsFunction bundles with esbuild, producing fast cold starts and small packages
    this.healthFn = new nodeLambda.NodejsFunction(this, 'HealthFn', {
      entry: 'lambda/health/index.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X, // Use modern Node.js 20 for security and features
      memorySize: 128,
      timeout: Duration.seconds(5),
      // Use workspace lockfile to ensure deterministic bundling in a PNPM monorepo
      // Point to the root lockfile relative to infra/ (ApiStack is under infra/lib)
      depsLockFilePath: '../pnpm-lock.yaml',
      // Externalize AWS SDK v3 modules to reduce bundle size (provided by Lambda runtime layer)
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: {
        // Surface table name for potential reads/writes; avoids hardcoding in code
        TABLE_NAME: props.table.tableName,
      },
    });

    // Allow-list CORS origins: localhost + optional public web origin(s) via context
    const allowedOriginsCtx = this.node.tryGetContext('webAllowedOrigins') as string | undefined;
    const parsedOrigins = (allowedOriginsCtx || '')
      .split(',')
      .map(o => o.trim())
      .filter(o => o.length > 0);
    if (!parsedOrigins.includes('http://localhost:5173')) parsedOrigins.push('http://localhost:5173');

    // Create a REST API to expose endpoints; good default for simple CRUD + healthchecks
    this.restApi = new apigw.RestApi(this, 'RestApi', {
      deployOptions: {
        stageName: 'prod',
      },
      cloudWatchRole: true,
      // Enable CORS for browser-based clients (Flutter web)
      defaultCorsPreflightOptions: {
        allowOrigins: apigw.Cors.ALL_ORIGINS,
        allowMethods: apigw.Cors.ALL_METHODS,
        allowHeaders: ['*'],
      },
    });

    // Ensure CORS headers also on 4XX/5XX (e.g., 401), so browsers see the actual error
    new apigw.GatewayResponse(this, 'ApiDefault4xx', {
      restApi: this.restApi,
      type: apigw.ResponseType.DEFAULT_4XX,
      responseHeaders: {
        'Access-Control-Allow-Origin': "'*'",
        'Access-Control-Allow-Headers': "'*'",
        'Access-Control-Allow-Methods': "'*'",
      },
    });
    new apigw.GatewayResponse(this, 'ApiDefault5xx', {
      restApi: this.restApi,
      type: apigw.ResponseType.DEFAULT_5XX,
      responseHeaders: {
        'Access-Control-Allow-Origin': "'*'",
        'Access-Control-Allow-Headers': "'*'",
        'Access-Control-Allow-Methods': "'*'",
      },
    });

    // Cognito Authorizer ensures only authenticated callers with valid id_token can access routes
    const authorizer = new apigw.CognitoUserPoolsAuthorizer(this, 'CognitoAuthorizer', {
      cognitoUserPools: [props.userPool],
      identitySource: 'method.request.header.Authorization',
    });

    // Add GET /health endpoint protected by Cognito
    const health = this.restApi.root.addResource('health');
    health.addMethod('GET', new apigw.LambdaIntegration(this.healthFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
      // Require id_token validation; API Gateway with Cognito authorizer uses ID token by default
      // No additional scopes required for simple access control
    });

    this.apiUrl = this.restApi.url;

    // Grant minimum required permissions to API lambdas to operate on the table
    // We intentionally limit actions and scope to table + its GSIs
    const tableArn = props.table.tableArn;
    const tableIndexesArn = `${tableArn}/index/*`;
    const ddbMinimalPolicy = new PolicyStatement({
      actions: [
        'dynamodb:GetItem',
        'dynamodb:PutItem',
        'dynamodb:Query',
        'dynamodb:UpdateItem',
        'dynamodb:DeleteItem',
      ],
      resources: [tableArn, tableIndexesArn],
    });
    this.healthFn.addToRolePolicy(ddbMinimalPolicy);

    // Contacts functions: CRUD handlers packaged from the api project
    this.contactsCreateFn = new nodeLambda.NodejsFunction(this, 'ContactsCreateFn', {
      entry: '../api/src/handlers/contacts/create.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.contactsListFn = new nodeLambda.NodejsFunction(this, 'ContactsListFn', {
      entry: '../api/src/handlers/contacts/list.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.contactsGetFn = new nodeLambda.NodejsFunction(this, 'ContactsGetFn', {
      entry: '../api/src/handlers/contacts/get.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.contactsUpdateFn = new nodeLambda.NodejsFunction(this, 'ContactsUpdateFn', {
      entry: '../api/src/handlers/contacts/update.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.contactsRemoveFn = new nodeLambda.NodejsFunction(this, 'ContactsRemoveFn', {
      entry: '../api/src/handlers/contacts/remove.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });

    // Grant minimum DynamoDB permissions to all contacts lambdas
    for (const fn of [
      this.contactsCreateFn,
      this.contactsListFn,
      this.contactsGetFn,
      this.contactsUpdateFn,
      this.contactsRemoveFn,
    ]) {
      fn.addToRolePolicy(ddbMinimalPolicy);
    }

    // REST resources for contacts
    const contacts = this.restApi.root.addResource('contacts');
    contacts.addMethod('POST', new apigw.LambdaIntegration(this.contactsCreateFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    contacts.addMethod('GET', new apigw.LambdaIntegration(this.contactsListFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });

    const contactById = contacts.addResource('{id}');
    contactById.addMethod('GET', new apigw.LambdaIntegration(this.contactsGetFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    contactById.addMethod('PUT', new apigw.LambdaIntegration(this.contactsUpdateFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    contactById.addMethod('DELETE', new apigw.LambdaIntegration(this.contactsRemoveFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });

    // Deals functions
    this.dealsCreateFn = new nodeLambda.NodejsFunction(this, 'DealsCreateFn', {
      entry: '../api/src/handlers/deals/create.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.dealsListFn = new nodeLambda.NodejsFunction(this, 'DealsListFn', {
      entry: '../api/src/handlers/deals/list.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.dealsGetFn = new nodeLambda.NodejsFunction(this, 'DealsGetFn', {
      entry: '../api/src/handlers/deals/get.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.dealsUpdateFn = new nodeLambda.NodejsFunction(this, 'DealsUpdateFn', {
      entry: '../api/src/handlers/deals/update.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.dealsRemoveFn = new nodeLambda.NodejsFunction(this, 'DealsRemoveFn', {
      entry: '../api/src/handlers/deals/remove.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    for (const fn of [
      this.dealsCreateFn,
      this.dealsListFn,
      this.dealsGetFn,
      this.dealsUpdateFn,
      this.dealsRemoveFn,
    ]) {
      fn.addToRolePolicy(ddbMinimalPolicy);
    }

    // REST resources for deals
    const deals = this.restApi.root.addResource('deals');
    deals.addMethod('POST', new apigw.LambdaIntegration(this.dealsCreateFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    deals.addMethod('GET', new apigw.LambdaIntegration(this.dealsListFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    const dealById = deals.addResource('{id}');
    dealById.addMethod('GET', new apigw.LambdaIntegration(this.dealsGetFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    dealById.addMethod('PUT', new apigw.LambdaIntegration(this.dealsUpdateFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
    dealById.addMethod('DELETE', new apigw.LambdaIntegration(this.dealsRemoveFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });

    // Uploads / Files endpoints only if bucket provided
    if (props.bucket) {
      this.uploadsPresignFn = new nodeLambda.NodejsFunction(this, 'UploadsPresignFn', {
        entry: '../api/src/handlers/uploads/presign.ts',
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_20_X,
        memorySize: 256,
        timeout: Duration.seconds(10),
        depsLockFilePath: '../pnpm-lock.yaml',
        bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
        environment: { TABLE_NAME: props.table.tableName, BUCKET_NAME: props.bucket.bucketName },
      });
      this.filesCreateFn = new nodeLambda.NodejsFunction(this, 'FilesCreateFn', {
        entry: '../api/src/handlers/files/create.ts',
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_20_X,
        memorySize: 256,
        timeout: Duration.seconds(10),
        depsLockFilePath: '../pnpm-lock.yaml',
        bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
        environment: { TABLE_NAME: props.table.tableName, BUCKET_NAME: props.bucket.bucketName },
      });
      this.filesListFn = new nodeLambda.NodejsFunction(this, 'FilesListFn', {
        entry: '../api/src/handlers/files/list.ts',
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_20_X,
        memorySize: 256,
        timeout: Duration.seconds(10),
        depsLockFilePath: '../pnpm-lock.yaml',
        bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
        environment: { TABLE_NAME: props.table.tableName, BUCKET_NAME: props.bucket.bucketName },
      });

      const filesPresignGetFn = new nodeLambda.NodejsFunction(this, 'FilesPresignGetFn', {
        entry: '../api/src/handlers/files/presign-get.ts',
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_20_X,
        memorySize: 256,
        timeout: Duration.seconds(10),
        depsLockFilePath: '../pnpm-lock.yaml',
        bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
        environment: { BUCKET_NAME: props.bucket.bucketName },
      });

      const filesRemoveFn = new nodeLambda.NodejsFunction(this, 'FilesRemoveFn', {
        entry: '../api/src/handlers/files/remove.ts',
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_20_X,
        memorySize: 256,
        timeout: Duration.seconds(10),
        depsLockFilePath: '../pnpm-lock.yaml',
        bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
        environment: { TABLE_NAME: props.table.tableName, BUCKET_NAME: props.bucket.bucketName },
      });

      // Permissions: DDB minimal already set via policy below; grant S3 put on org prefix via IAM policy
      const s3PutPolicy = new PolicyStatement({
        actions: ['s3:PutObject'],
        resources: [
          `${props.bucket.bucketArn}/org/*`,
        ],
      });
      this.uploadsPresignFn.addToRolePolicy(s3PutPolicy);
      // filesCreate/list do not need S3 write; metadata only in DDB

      const uploads = this.restApi.root.addResource('uploads');
      uploads.addResource('presign').addMethod('POST', new apigw.LambdaIntegration(this.uploadsPresignFn), {
        authorizer,
        authorizationType: apigw.AuthorizationType.COGNITO,
      });

      const files = this.restApi.root.addResource('files');
      files.addMethod('POST', new apigw.LambdaIntegration(this.filesCreateFn), {
        authorizer,
        authorizationType: apigw.AuthorizationType.COGNITO,
      });
      files.addMethod('GET', new apigw.LambdaIntegration(this.filesListFn), {
        authorizer,
        authorizationType: apigw.AuthorizationType.COGNITO,
      });
      files.addResource('presign').addMethod('GET', new apigw.LambdaIntegration(filesPresignGetFn), {
        authorizer,
        authorizationType: apigw.AuthorizationType.COGNITO,
      });
      const fileById = files.addResource('{id}');
      fileById.addMethod('DELETE', new apigw.LambdaIntegration(filesRemoveFn), {
        authorizer,
        authorizationType: apigw.AuthorizationType.COGNITO,
      });

      // Grant DynamoDB minimal permissions to file metadata handlers
      for (const fn of [this.filesCreateFn, this.filesListFn]) {
        fn.addToRolePolicy(ddbMinimalPolicy);
      }

      // Allow presign-get lambda to read objects (for presign) — S3 GetObject permission scope to bucket
      filesPresignGetFn.addToRolePolicy(new PolicyStatement({
        actions: ['s3:GetObject'],
        resources: [`${props.bucket.bucketArn}/org/*`],
      }));
      filesPresignGetFn.addToRolePolicy(new PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [props.bucket.bucketArn],
        conditions: { StringLike: { 's3:prefix': ['org/*'] } },
      }));

      // Delete needs read metadata (DDB) + delete S3 object
      filesRemoveFn.addToRolePolicy(ddbMinimalPolicy);
      filesRemoveFn.addToRolePolicy(new PolicyStatement({
        actions: ['s3:DeleteObject'],
        resources: [`${props.bucket.bucketArn}/org/*`],
      }));
    }

    // Activities route
    this.activitiesListFn = new nodeLambda.NodejsFunction(this, 'ActivitiesListFn', {
      entry: '../api/src/handlers/activities/list.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { TABLE_NAME: props.table.tableName },
    });
    this.activitiesListFn.addToRolePolicy(ddbMinimalPolicy);

    const activities = this.restApi.root.addResource('activities');
    activities.addMethod('GET', new apigw.LambdaIntegration(this.activitiesListFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });

    // /config endpoint (public or protected? protect for now to include org-scoped context later)
    this.configGetFn = new nodeLambda.NodejsFunction(this, 'ConfigGetFn', {
      entry: '../api/src/handlers/config/get.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      depsLockFilePath: '../pnpm-lock.yaml',
      bundling: { externalModules: ['@aws-sdk/*', '@smithy/*'], minify: true },
      environment: { FLAGS_PARAM_NAME: '/crm-lite/flags' },
    });
    // Allow read-only access to SSM parameter
    this.configGetFn.addToRolePolicy(new PolicyStatement({
      actions: ['ssm:GetParameter'],
      resources: ['*'],
    }));

    const config = this.restApi.root.addResource('config');
    config.addMethod('GET', new apigw.LambdaIntegration(this.configGetFn), {
      authorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });
  }
}


