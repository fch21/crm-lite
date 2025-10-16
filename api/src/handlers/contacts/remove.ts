import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, noContent, serverError, unauthorized } from '../../lib/response';
import { remove } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const contactId = (event?.pathParameters?.contactId || event?.pathParameters?.id) as string | undefined;
    if (!contactId) return badRequest('Missing contactId');

    await remove({ pk: `ORG#${caller.orgId}`, sk: `CONTACT#${contactId}` });
    return noContent();
  } catch (err: any) {
    return serverError('Failed to delete contact', { error: err?.message });
  }
}, { component: 'contacts.remove' });


