import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, ok, serverError, unauthorized } from '../../lib/response';
import { query } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const qs = event?.queryStringParameters || {};
    const limit = Math.min(Number(qs.limit) || 25, 100);

    // Filter by contactId (GSI3)
    const contactId = qs.contactId as string | undefined;
    if (contactId) {
      const res = await query({
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :gsi3pk AND begins_with(GSI3SK, :gsi3sk)',
        ExpressionAttributeValues: {
          ':gsi3pk': `CONTACT#${contactId}`,
          ':gsi3sk': 'DEAL#',
        },
        Limit: limit,
        ScanIndexForward: true,
      });
      return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
    }

    // Filter by stage/status and date range using GSI2
    const stage = qs.stage as string | undefined;
    const status = qs.status as string | undefined;
    const from = qs.from as string | undefined; // ISO
    const to = qs.to as string | undefined; // ISO

    if (stage && status) {
      const values: Record<string, unknown> = {
        ':gsi2pk': `DEAL#${stage}#${status}`,
      };
      let keyCondition = 'GSI2PK = :gsi2pk';
      if (from && to) {
        keyCondition += ' AND GSI2SK BETWEEN :from AND :to';
        values[':from'] = from;
        values[':to'] = to;
      } else if (from) {
        keyCondition += ' AND GSI2SK >= :from';
        values[':from'] = from;
      } else if (to) {
        keyCondition += ' AND GSI2SK <= :to';
        values[':to'] = to;
      }

      const res = await query({
        IndexName: 'GSI2',
        KeyConditionExpression: keyCondition,
        ExpressionAttributeValues: values,
        Limit: limit,
        ScanIndexForward: true,
      });
      return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
    }

    // If only stage OR only status provided, fall back to org PK scan with filter
    if (stage || status) {
      const filterParts: string[] = [];
      const values: Record<string, unknown> = {
        ':pk': `ORG#${caller.orgId}`,
        ':prefix': 'DEAL#',
      };
      const names: Record<string, string> = {};
      if (stage) {
        filterParts.push('#stage = :stage');
        values[':stage'] = stage;
        names['#stage'] = 'stage';
      }
      if (status) {
        filterParts.push('#status = :status');
        values[':status'] = status;
        names['#status'] = 'status';
      }
      const res = await query({
        KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
        ExpressionAttributeValues: values,
        ExpressionAttributeNames: Object.keys(names).length ? names : undefined,
        FilterExpression: filterParts.join(' AND '),
        Limit: limit,
        ScanIndexForward: true,
      });
      return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
    }

    // Default: list all deals under org via PK/SK prefix
    const res = await query({
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `ORG#${caller.orgId}`,
        ':prefix': 'DEAL#',
      },
      Limit: limit,
      ScanIndexForward: true,
    });
    return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
  } catch (err: any) {
    return serverError('Failed to list deals', { error: err?.message });
  }
}, { component: 'deals.list' });


