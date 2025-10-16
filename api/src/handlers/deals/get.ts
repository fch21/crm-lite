import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, notFound, ok, serverError, unauthorized } from '../../lib/response';
import { get } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const id = (event?.pathParameters?.id || event?.pathParameters?.dealId) as string | undefined;
    if (!id) return badRequest('Missing dealId');

    const res = await get({ pk: `ORG#${caller.orgId}`, sk: `DEAL#${id}` });
    if (!res.Item) return notFound('Deal not found');
    return ok(res.Item);
  } catch (err: any) {
    return serverError('Failed to get deal', { error: err?.message });
  }
}, { component: 'deals.get' });


