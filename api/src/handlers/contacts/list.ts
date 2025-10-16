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

    // Optional filters: email (use GSI1) or q (simple name contains)
    const email = (qs.email as string | undefined)?.toLowerCase();
    const q = qs.q as string | undefined;

    if (email) {
      const res = await query({
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :gsi1pk AND begins_with(GSI1SK, :gsi1sk)',
        ExpressionAttributeValues: {
          ':gsi1pk': `ORG#${caller.orgId}`,
          ':gsi1sk': `CONTACTEMAIL#${email}`,
        },
        Limit: limit,
        ScanIndexForward: true,
      });
      return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
    }

    // Basic name search using a controlled contains filter
    // Note: This uses a Query on the partition with a FilterExpression; in real systems,
    // prefer a dedicated GSI for text search to avoid scans.
    const res = await query({
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `ORG#${caller.orgId}`,
        ':prefix': 'CONTACT#',
        ...(q ? { ':q': q } : {}),
      },
      FilterExpression: q ? 'contains(#name, :q)' : undefined,
      ExpressionAttributeNames: q ? { '#name': 'name' } : undefined,
      Limit: limit,
      ScanIndexForward: true,
    });
    return ok({ items: res.Items ?? [], count: res.Count ?? 0 });
  } catch (err: any) {
    return serverError('Failed to list contacts', { error: err?.message });
  }
}, { component: 'contacts.list' });


