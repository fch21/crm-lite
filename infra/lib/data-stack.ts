import { Stack, StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

export class DataStack extends Stack {
  /** Expose the DynamoDB table so other stacks (API) can use it. */
  public readonly table: dynamodb.Table;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // A single-table design to store CRM entities (contacts, deals, etc.)
    // Using PK/SK provides flexible access patterns and efficient queries
    this.table = new dynamodb.Table(this, 'CrmTable', {
      tableName: 'CrmTable',
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST, // Simplifies cost and scaling (on-demand)
      // Use modern PITR spec (deprecated field replaced by pointInTimeRecoverySpecification)
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });

    // GSI1: contacts by email (e.g., GSI1PK = CONTACT#EMAIL, GSI1SK = <email>)
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    // GSI2: deals by stage/status/dueAt (e.g., GSI2PK = DEAL#STAGE#STATUS, GSI2SK = <dueAt>)
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
    });

    // GSI3: deals by contactId (e.g., GSI3PK = CONTACT#<id>, GSI3SK = DEAL#<id>)
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI3',
      partitionKey: { name: 'GSI3PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI3SK', type: dynamodb.AttributeType.STRING },
    });
  }
}


