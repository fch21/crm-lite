import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, ok, preconditionFailed, serverError, unauthorized } from '../../lib/response';
import { dealUpdateSchema } from '../../lib/validation';
import { update } from '../../lib/ddb';
import { logActivity } from '../../lib/activity';

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const body = JSON.parse(event.body || '{}');
    if (!body.dealId && event?.pathParameters?.id) body.dealId = event.pathParameters.id;
    const input = dealUpdateSchema.parse(body);

    const now = new Date().toISOString();
    const updates: string[] = ['updatedAt = :now', 'version = version + :one'];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = { ':now': now, ':one': 1, ':expectedVersion': input.version };

    if (input.title !== undefined) {
      updates.push('#title = :title');
      names['#title'] = 'title';
      values[':title'] = input.title;
    }
    if (input.stage !== undefined) {
      updates.push('#stage = :stage');
      names['#stage'] = 'stage';
      values[':stage'] = input.stage;
    }
    if (input.status !== undefined) {
      updates.push('#status = :status');
      names['#status'] = 'status';
      values[':status'] = input.status;
    }
    if (input.dueAt !== undefined) {
      updates.push('#dueAt = :dueAt');
      names['#dueAt'] = 'dueAt';
      values[':dueAt'] = input.dueAt;
    }
    if (input.value !== undefined) {
      updates.push('#value = :value');
      names['#value'] = 'value';
      values[':value'] = input.value;
    }
    if (input.tags !== undefined) {
      updates.push('#tags = :tags');
      names['#tags'] = 'tags';
      values[':tags'] = input.tags;
    }
    if (input.contactId !== undefined) {
      updates.push('#contactId = :contactId');
      names['#contactId'] = 'contactId';
      values[':contactId'] = input.contactId;
    }

    // Maintain GSIs when stage/status/dueAt/contactId change
    if (input.stage !== undefined || input.status !== undefined) {
      // When only one side changes, we need the other current value; for simplicity,
      // require both stage and status be provided together by client for GSI2 correctness.
      if (input.stage === undefined || input.status === undefined) {
        throw { name: 'ZodError', issues: [{ message: 'stage and status must be provided together for update' }] };
      }
      updates.push('GSI2PK = :gsi2pk');
      values[':gsi2pk'] = `DEAL#${input.stage}#${input.status}`;
    }
    if (input.dueAt !== undefined) {
      updates.push('GSI2SK = :gsi2sk');
      values[':gsi2sk'] = input.dueAt;
    }
    if (input.contactId !== undefined) {
      if (input.contactId === null) {
        updates.push('REMOVE GSI3PK, GSI3SK');
      } else {
        updates.push('GSI3PK = :gsi3pk, GSI3SK = :gsi3sk');
        values[':gsi3pk'] = `CONTACT#${input.contactId}`;
        values[':gsi3sk'] = `DEAL#${input.dealId}`;
      }
    }

    const res = await update({
      Key: { pk: `ORG#${caller.orgId}`, sk: `DEAL#${input.dealId}` },
      UpdateExpression: `SET ${updates.join(', ')}`,
      ExpressionAttributeNames: Object.keys(names).length ? names : undefined,
      ExpressionAttributeValues: values,
      ConditionExpression: 'version = :expectedVersion',
      ReturnValues: 'ALL_NEW',
    });

    // Emit activity with what changed (only keys present in input)
    await logActivity({
      orgId: caller.orgId,
      type: 'deal.updated',
      dealId: input.dealId,
      contactId: input.contactId ?? undefined,
      payload: Object.fromEntries(Object.entries(input).filter(([k]) => k !== 'dealId' && k !== 'version')),
    });

    return ok(res.Attributes ?? {});
  } catch (err: any) {
    if (err?.name === 'ConditionalCheckFailedException') return preconditionFailed('Version mismatch');
    if (err?.name === 'ZodError') return badRequest('Invalid input', err.issues);
    return serverError('Failed to update deal', { error: err?.message });
  }
}, { component: 'deals.update' });


