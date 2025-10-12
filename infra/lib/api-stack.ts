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
}

export class ApiStack extends Stack {
  /** Expose the API URL for consumers and outputs. */
  public readonly apiUrl: string;

  /** Expose the API Gateway REST API resource. */
  public readonly restApi: apigw.RestApi;

  /** Expose the Health function for potential tests or references. */
  public readonly healthFn: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    // NodejsFunction bundles with esbuild, producing fast cold starts and small packages
    this.healthFn = new nodeLambda.NodejsFunction(this, 'HealthFn', {
      entry: 'lambda/health/index.ts',
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X, // Use modern Node.js 20 for security and features
      memorySize: 128,
      timeout: Duration.seconds(5),
      environment: {
        // Surface table name for potential reads/writes; avoids hardcoding in code
        TABLE_NAME: props.table.tableName,
      },
    });

    // Create a REST API to expose endpoints; good default for simple CRUD + healthchecks
    this.restApi = new apigw.RestApi(this, 'RestApi', {
      deployOptions: {
        stageName: 'prod',
      },
      cloudWatchRole: true,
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
  }
}


