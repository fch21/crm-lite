import { Stack, StackProps, RemovalPolicy, CfnOutput, Duration } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import { Construct } from 'constructs';

/**
 * Simple S3 website hosting for the Flutter Web build.
 * NOTE: This uses publicReadAccess for fast MVP hosting. For production, prefer CloudFront + OAC.
 */
export class WebStack extends Stack {
  public readonly websiteUrl: string;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // Private bucket (no public policy) to avoid Block Public Access issues
    const siteBucket = new s3.Bucket(this, 'WebBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN,
      autoDeleteObjects: false,
    });

    // Deploy local Flutter Web artifacts to the bucket
    new s3deploy.BucketDeployment(this, 'DeployWeb', {
      sources: [s3deploy.Source.asset('../app/crm_lite_app/build/web')],
      destinationBucket: siteBucket,
      prune: true,
    });

    // CloudFront distribution with OAI, SPA fallback to index.html
    const oai = new cloudfront.OriginAccessIdentity(this, 'WebOAI');
    siteBucket.grantRead(oai.grantPrincipal);

    const dist = new cloudfront.Distribution(this, 'WebDistribution', {
      defaultRootObject: 'index.html',
      defaultBehavior: { origin: new origins.S3Origin(siteBucket, { originAccessIdentity: oai }) },
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.minutes(1) },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.minutes(1) },
      ],
    });

    this.websiteUrl = `https://${dist.domainName}`;
    new CfnOutput(this, 'WebsiteURL', { value: this.websiteUrl });
    new CfnOutput(this, 'BucketName', { value: siteBucket.bucketName });
  }
}