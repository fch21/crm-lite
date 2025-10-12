import * as cdk from 'aws-cdk-lib';
import { Stack, StackProps } from 'aws-cdk-lib';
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

    // Create a User Pool Client configured for PKCE (no client secret) and Authorization Code flow
    this.userPoolClient = this.userPool.addClient('UserPoolClient', {
      generateSecret: false, // PKCE requires public client without secret
      disableOAuth: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        // Temporary callback URIs for local/dev and a custom scheme
        callbackUrls: ['http://localhost:5173/callback', 'myapp://callback'],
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
    const domainPrefix = props?.domainPrefix ?? this.defaultDomainPrefix();
    this.userPool.addDomain('HostedUiDomain', {
      cognitoDomain: { domainPrefix },
    });

    // Compute the Hosted UI base domain URL for use in frontends and outputs
    this.hostedUiDomain = `https://${domainPrefix}.auth.${cdk.Stack.of(this).region}.amazoncognito.com`;
  }

  /** Build a mostly-unique domain prefix from stack name and account (good enough for demos). */
  private defaultDomainPrefix(): string {
    const base = `${cdk.Stack.of(this).stackName}-${cdk.Stack.of(this).account}`
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-');
    // Cognito domain prefix must be <= 63 chars
    return base.slice(0, 63);
  }
}


