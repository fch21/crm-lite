import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand,
} from '@aws-sdk/lib-dynamodb';

// Create a single DocumentClient instance for all handlers (cheap reuse inside Lambda)
const ddbClient = new DynamoDBClient({});
export const docClient = DynamoDBDocumentClient.from(ddbClient, {
  marshallOptions: { removeUndefinedValues: true },
});

export const TABLE_NAME = process.env.TABLE_NAME as string;

export const put = (item: Record<string, unknown>, condition?: string, exprValues?: Record<string, unknown>) =>
  docClient.send(new PutCommand({ TableName: TABLE_NAME, Item: item, ConditionExpression: condition, ExpressionAttributeValues: exprValues }));

export const get = (key: Record<string, unknown>) =>
  docClient.send(new GetCommand({ TableName: TABLE_NAME, Key: key }));

export const query = (params: Omit<QueryCommand['input'], 'TableName'>) =>
  docClient.send(new QueryCommand({ ...params, TableName: TABLE_NAME }));

export const update = (params: Omit<UpdateCommand['input'], 'TableName'>) =>
  docClient.send(new UpdateCommand({ ...params, TableName: TABLE_NAME }));

export const remove = (key: Record<string, unknown>) =>
  docClient.send(new DeleteCommand({ TableName: TABLE_NAME, Key: key }));


