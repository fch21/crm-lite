import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, ok, preconditionFailed, serverError, unauthorized } from '../../lib/response';
import { contactUpdateSchema } from '../../lib/validation';
import { update } from '../../lib/ddb';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const parsedBody = JSON.parse(event.body || '{}');
    // Allow path param id to serve as contactId when not provided in body
    if (!parsedBody.contactId && event?.pathParameters?.id) {
      parsedBody.contactId = event.pathParameters.id;
    }
    const input = contactUpdateSchema.parse(parsedBody);

    const now = new Date().toISOString();
    const emailLower = input.email?.toLowerCase();

    // Build update expressions dynamically
    const updates: string[] = ['updatedAt = :now'];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = { ':now': now };

    if (input.name !== undefined) {
      updates.push('#name = :name');
      names['#name'] = 'name';
      values[':name'] = input.name;
    }
    if (emailLower !== undefined) {
      updates.push('email = :email');
      updates.push('GSI1SK = :gsi1sk');
      values[':email'] = emailLower;
      values[':gsi1sk'] = `CONTACTEMAIL#${emailLower}`;
    }
    if (input.phone !== undefined) {
      updates.push('phone = :phone');
      values[':phone'] = input.phone;
    }
    if (input.tags !== undefined) {
      updates.push('tags = :tags');
      values[':tags'] = input.tags;
    }

    // optimistic concurrency control using expected version
    updates.push('version = version + :one');
    values[':one'] = 1;
    // Provide the expected current version for the condition expression
    values[':expectedVersion'] = input.version;

    const res = await update({
      Key: { pk: `ORG#${caller.orgId}`, sk: `CONTACT#${input.contactId}` },
      UpdateExpression: `SET ${updates.join(', ')}`,
      ExpressionAttributeNames: Object.keys(names).length ? names : undefined,
      ExpressionAttributeValues: values,
      ConditionExpression: 'version = :expectedVersion',
      ReturnValues: 'ALL_NEW',
    });

    return ok(res.Attributes ?? {});
  } catch (err: any) {
    if (err?.name === 'ConditionalCheckFailedException') {
      return preconditionFailed('Version mismatch');
    }
    if (err?.name === 'ZodError') return badRequest('Invalid input', err.issues);
    return serverError('Failed to update contact', { error: err?.message });
  }
}, { component: 'contacts.update' });


