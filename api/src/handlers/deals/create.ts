import { v4 as uuid } from 'uuid';
import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, conflict, created, serverError, unauthorized } from '../../lib/response';
import { dealCreateSchema } from '../../lib/validation';
import { put } from '../../lib/ddb';
import { logActivity } from '../../lib/activity';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const parsedBody = JSON.parse(event.body || '{}');
    const input = dealCreateSchema.parse(parsedBody);

    const now = new Date().toISOString();
    const dealId = input.dealId || uuid();
    const gsi2pk = `DEAL#${input.stage}#${input.status}`;
    const gsi2sk = input.dueAt ?? now; // default to now if not provided

    const item: Record<string, unknown> = {
      pk: `ORG#${caller.orgId}`,
      sk: `DEAL#${dealId}`,
      GSI2PK: gsi2pk,
      GSI2SK: gsi2sk,
      dealId,
      title: input.title,
      stage: input.stage,
      status: input.status,
      dueAt: gsi2sk,
      contactId: input.contactId ?? null,
      value: input.value ?? 0,
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
      version: 1,
      createdBy: caller.sub,
    };

    if (input.contactId) {
      item['GSI3PK'] = `CONTACT#${input.contactId}`;
      item['GSI3SK'] = `DEAL#${dealId}`;
    }

    await put(item, 'attribute_not_exists(sk)');

    // Emit an activity record for auditing and timelines
    await logActivity({
      orgId: caller.orgId,
      type: 'deal.created',
      dealId,
      contactId: input.contactId ?? null,
      payload: { title: input.title, stage: input.stage, status: input.status, dueAt: gsi2sk },
    });

    return created({ dealId });
  } catch (err: any) {
    if (err?.name === 'ConditionalCheckFailedException') {
      return conflict('Deal already exists');
    }
    if (err?.name === 'ZodError') return badRequest('Invalid input', err.issues);
    return serverError('Failed to create deal', { error: err?.message });
  }
}, { component: 'deals.create' });


