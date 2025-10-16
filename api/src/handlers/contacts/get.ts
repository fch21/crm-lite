import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, notFound, ok, serverError, unauthorized } from '../../lib/response';
import { get } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const contactId = (event?.pathParameters?.contactId || event?.pathParameters?.id) as string | undefined;
    if (!contactId) return badRequest('Missing contactId');

    const res = await get({ pk: `ORG#${caller.orgId}`, sk: `CONTACT#${contactId}` });
    if (!res.Item) return notFound('Contact not found');
    return ok(res.Item);
  } catch (err: any) {
    return serverError('Failed to get contact', { error: err?.message });
  }
}, { component: 'contacts.get' });


