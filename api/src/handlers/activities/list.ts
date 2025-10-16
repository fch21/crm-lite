import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, ok, serverError, unauthorized } from '../../lib/response';
import { query } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const qs = event?.queryStringParameters || {};
    const limit = Math.min(Number(qs.limit) || 25, 200);
    const type = qs.type as string | undefined; // optional filter by type prefix

    // We list activities by org, optionally restricting by type prefix
    const begins = type ? `ACT#${type}` : 'ACT#';

    const res = await query({
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :begins)',
      ExpressionAttributeValues: {
        ':pk': `ORG#${caller.orgId}`,
        ':begins': begins,
      },
      Limit: limit,
      ScanIndexForward: false,
    });

    return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
  } catch (err: any) {
    return serverError('Failed to list activities', { error: err?.message });
  }
}, { component: 'activities.list' });


