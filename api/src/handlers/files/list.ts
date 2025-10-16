import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { ok, serverError, unauthorized } from '../../lib/response';
import { query } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const qs = event?.queryStringParameters || {};
    const limit = Math.min(Number(qs.limit) || 25, 100);

    const res = await query({
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `ORG#${caller.orgId}`,
        ':prefix': 'FILE#',
      },
      Limit: limit,
      ScanIndexForward: false,
    });
    return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
  } catch (err: any) {
    return serverError('Failed to list files', { error: err?.message });
  }
}, { component: 'files.list' });


