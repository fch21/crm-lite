import { v4 as uuid } from 'uuid';
import { withLogging } from '../../lib/middleware/log';
import { getCallerFromEvent } from '../../lib/auth';
import { badRequest, conflict, created, serverError, unauthorized } from '../../lib/response';
import { contactCreateSchema } from '../../lib/validation';
import { put } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  // Enforce authenticated caller; data isolation by org
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const requestId = event?.requestContext?.requestId || uuid();
    const parsedBody = JSON.parse(event.body || '{}');
    const input = contactCreateSchema.parse(parsedBody);

    const now = new Date().toISOString();
    const contactId = input.contactId || uuid();
    const emailLower = input.email.toLowerCase();

    // Single-table keys and GSI for email lookups
    const item = {
      pk: `ORG#${caller.orgId}`,
      sk: `CONTACT#${contactId}`,
      GSI1PK: `ORG#${caller.orgId}`,
      GSI1SK: `CONTACTEMAIL#${emailLower}`,

      contactId,
      name: input.name,
      email: emailLower,
      phone: input.phone ?? '',
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
      version: 1, // start optimistic concurrency versioning at 1
      requestId,
      createdBy: caller.sub,
    };

    // Idempotent create: ensure we do not overwrite an existing contact
    await put(item, 'attribute_not_exists(sk)');

    return created({ contactId, requestId });
  } catch (err: any) {
    if (err?.name === 'ConditionalCheckFailedException') {
      return conflict('Contact already exists');
    }
    if (err?.name === 'ZodError') return badRequest('Invalid input', err.issues);
    return serverError('Failed to create contact', { error: err?.message });
  }
}, { component: 'contacts.create' });


