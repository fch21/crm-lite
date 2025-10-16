import { v4 as uuid } from 'uuid';
import { put } from './ddb';

export interface ActivityPayload {
  [key: string]: unknown;
}

// Write an activity log entry under the organization partition.
// We keep a chronological sortable key and optional linkage to deal/contact.
export async function logActivity(params: {
  orgId: string;
  type: string; // e.g., 'deal.created', 'deal.updated', 'file.created'
  dealId?: string | null;
  contactId?: string | null;
  payload?: ActivityPayload;
}) {
  const now = new Date().toISOString();
  const id = uuid();
  const sk = `ACT#${params.type}#${now}#${id}`; // keeps chronological order per type

  const item = {
    pk: `ORG#${params.orgId}`,
    sk,
    activityId: id,
    type: params.type,
    dealId: params.dealId ?? null,
    contactId: params.contactId ?? null,
    payload: params.payload ?? {},
    createdAt: now,
  } as const;

  await put(item, 'attribute_not_exists(sk)');
}


