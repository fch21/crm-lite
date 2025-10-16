import * as cdk from 'aws-cdk-lib';
import { Stack, StackProps, CfnOutput } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as apigw from 'aws-cdk-lib/aws-apigateway';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export interface OutputsStackProps extends StackProps {
  readonly userPool: cognito.IUserPool;
  readonly userPoolClientId: string;
  readonly hostedUiDomain: string;
  readonly apiUrl: string;
  readonly table?: dynamodb.ITable;
  readonly bucket?: s3.IBucket;
}

export class OutputsStack extends Stack {
  constructor(scope: Construct, id: string, props: OutputsStackProps) {
    super(scope, id, props);

    // User Pool ID helps the frontend and tools refer to the auth backend
    new CfnOutput(this, 'UserPoolId', {
      value: props.userPool.userPoolId,
      exportName: `${cdk.Stack.of(this).stackName}:UserPoolId`,
    });

    // Client ID is required by SPA/native apps to start PKCE flows
    new CfnOutput(this, 'UserPoolClientId', {
      value: props.userPoolClientId,
      exportName: `${cdk.Stack.of(this).stackName}:UserPoolClientId`,
    });

    // Hosted UI domain allows easy OIDC login without custom UI
    new CfnOutput(this, 'HostedUIDomain', {
      value: props.hostedUiDomain,
      exportName: `${cdk.Stack.of(this).stackName}:HostedUIDomain`,
    });

    // API URL is the base URL for REST clients and documented access
    new CfnOutput(this, 'ApiUrl', {
      value: props.apiUrl,
      exportName: `${cdk.Stack.of(this).stackName}:ApiUrl`,
    });

    if (props.table) {
      // Table ARN uniquely identifies the DynamoDB resource across AWS
      new CfnOutput(this, 'CrmTableArn', {
        value: props.table.tableArn,
        exportName: `${cdk.Stack.of(this).stackName}:CrmTableArn`,
      });

      // Table Name is convenient for SDK calls and diagnostics
      new CfnOutput(this, 'CrmTableName', {
        value: props.table.tableName,
        exportName: `${cdk.Stack.of(this).stackName}:CrmTableName`,
      });
    }

    if (props.bucket) {
      new CfnOutput(this, 'BucketName', {
        value: props.bucket.bucketName,
        exportName: `${cdk.Stack.of(this).stackName}:BucketName`,
      });
    }
  }
}


