import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, created, serverError, unauthorized } from '../../lib/response';
import { z } from 'zod';
import { put } from '../../lib/ddb';
import { v4 as uuid } from 'uuid';
import { logActivity } from '../../lib/activity';

const schema = z.object({
  key: z.string().min(1),
  contentType: z.string().min(1),
  size: z.number().int().nonnegative().optional(),
  dealId: z.string().min(1).optional(),
  contactId: z.string().min(1).optional(),
  filename: z.string().min(1).optional(),
});

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const body = JSON.parse(event.body || '{}');
    const input = schema.parse(body);

    const now = new Date().toISOString();
    const fileId = uuid();

    const item: Record<string, unknown> = {
      pk: `ORG#${caller.orgId}`,
      sk: `FILE#${fileId}`,
      fileId,
      key: input.key,
      contentType: input.contentType,
      size: input.size ?? null,
      filename: input.filename ?? null,
      dealId: input.dealId ?? null,
      contactId: input.contactId ?? null,
      createdAt: now,
      updatedAt: now,
      version: 1,
      createdBy: caller.sub,
    };

    await put(item, 'attribute_not_exists(sk)');
    await logActivity({
      orgId: caller.orgId,
      type: 'file.created',
      dealId: input.dealId ?? null,
      contactId: input.contactId ?? null,
      payload: { key: input.key, contentType: input.contentType, filename: input.filename, size: input.size ?? null },
    });
    return created({ fileId });
  } catch (err: any) {
    if (err?.name === 'ZodError') return badRequest('Invalid input', err.issues);
    return serverError('Failed to create file metadata', { error: err?.message });
  }
}, { component: 'files.create' });


