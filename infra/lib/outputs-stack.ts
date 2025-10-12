import * as cdk from 'aws-cdk-lib';
import { Stack, StackProps, CfnOutput } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as apigw from 'aws-cdk-lib/aws-apigateway';
import { Construct } from 'constructs';

export interface OutputsStackProps extends StackProps {
  readonly userPool: cognito.IUserPool;
  readonly userPoolClientId: string;
  readonly hostedUiDomain: string;
  readonly apiUrl: string;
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
  }
}


