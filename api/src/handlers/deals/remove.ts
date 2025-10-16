import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, noContent, serverError, unauthorized } from '../../lib/response';
import { remove } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const id = (event?.pathParameters?.id || event?.pathParameters?.dealId) as string | undefined;
    if (!id) return badRequest('Missing dealId');

    await remove({ pk: `ORG#${caller.orgId}`, sk: `DEAL#${id}` });
    return noContent();
  } catch (err: any) {
    return serverError('Failed to delete deal', { error: err?.message });
  }
}, { component: 'deals.remove' });


