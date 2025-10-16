import * as cdk from 'aws-cdk-lib';
import { Stack, StackProps, CfnOutput } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

export interface AuthStackProps extends StackProps {
  /** Optional explicit domain prefix for Cognito Hosted UI (must be globally unique in region). */
  readonly domainPrefix?: string;
}

export class AuthStack extends Stack {
  /** Expose the User Pool so other stacks can reference it. */
  public readonly userPool: cognito.UserPool;

  /** Expose the User Pool Client for client-side auth flows (PKCE). */
  public readonly userPoolClient: cognito.UserPoolClient;

  /** Expose the Hosted UI base domain URL for frontend redirects. */
  public readonly hostedUiDomain: string;

  constructor(scope: Construct, id: string, props?: AuthStackProps) {
    super(scope, id, props);

    // Create a Cognito User Pool where users sign in with email (simple, familiar login attribute)
    this.userPool = new cognito.UserPool(this, 'UserPool', {
      signInAliases: { email: true },
      // Self sign-up is commonly useful for demos; disable in production if needed
      selfSignUpEnabled: true,
      // Keep password policy simple for demo; tighten in production
      passwordPolicy: {
        minLength: 8,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
    });

    // Optional extra callback/logout URLs (e.g., CloudFront domain) via CDK context
    const extraCallback = this.node.tryGetContext('webCallbackUrl') as string | undefined;
    const extraLogout = this.node.tryGetContext('webSignoutUrl') as string | undefined;

    const callbackUrls = ['http://localhost:5173/callback'];
    if (extraCallback) callbackUrls.push(extraCallback);
    const logoutUrls = ['http://localhost:5173/'];
    if (extraLogout) logoutUrls.push(extraLogout);

    // Create a User Pool Client configured for Authorization Code flow (PKCE in production)
    this.userPoolClient = this.userPool.addClient('UserPoolClient', {
      generateSecret: false, // PKCE requires a public client without a client secret
      disableOAuth: false,
      oAuth: {
        // Enable Authorization Code for production (with PKCE) and Implicit for quick local testing only
        flows: { authorizationCodeGrant: true, implicitCodeGrant: true },
        // Callback/Logout URLs (localhost + optional CloudFront domain passed via context)
        callbackUrls,
        logoutUrls,
        // OpenID Connect scopes needed by most apps to identify the user
        scopes: [
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.PROFILE,
        ],
      },
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO],
      preventUserExistenceErrors: true,
    });

    // Add a Cognito-hosted domain so we can use the Hosted UI (reduces custom UI work)
    // Domain prefix must be globally unique in the region; for demos we compose account+region
    const domainPrefix = (props?.domainPrefix ?? this.defaultDomainPrefix()).toLowerCase();
    this.userPool.addDomain('HostedUiDomain', {
      cognitoDomain: { domainPrefix },
    });

    // Compute the Hosted UI base domain URL for use in frontends and outputs
    this.hostedUiDomain = `https://${domainPrefix}.auth.${cdk.Stack.of(this).region}.amazoncognito.com`;

    // Useful outputs for consumers (frontend env, manual testing)
    new CfnOutput(this, 'HostedUIDomain', {
      value: this.hostedUiDomain,
      exportName: `${cdk.Stack.of(this).stackName}:HostedUIDomain`,
    });
    new CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      exportName: `${cdk.Stack.of(this).stackName}:UserPoolId`,
    });
    new CfnOutput(this, 'UserPoolClientId', {
      value: this.userPoolClient.userPoolClientId,
      exportName: `${cdk.Stack.of(this).stackName}:UserPoolClientId`,
    });
  }

  /** Build a region/account-unique domain prefix for Hosted UI (good enough for demos). */
  private defaultDomainPrefix(): string {
    const acc = cdk.Stack.of(this).account;
    const reg = cdk.Stack.of(this).region;
    // Format: crmlite-<account>-<region> to keep uniqueness and readability
    const base = `crmlite-${acc}-${reg}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    return base.slice(0, 63); // max allowed by Cognito
  }
}


