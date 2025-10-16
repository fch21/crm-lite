import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, noContent, notFound, serverError, unauthorized } from '../../lib/response';
import { get, remove } from '../../lib/ddb';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';

const s3 = new S3Client({});

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();
  try {
    const fileId = (event?.pathParameters?.id as string | undefined) || undefined;
    if (!fileId) return badRequest('Missing file id');

    // Load metadata to get S3 key
    const res = await get({ pk: `ORG#${caller.orgId}`, sk: `FILE#${fileId}` });
    const item = res.Item as any;
    if (!item) return notFound('File not found');
    const key = item.key as string | undefined;
    const bucket = process.env.BUCKET_NAME as string;
    if (!bucket || !key) return serverError('Missing bucket or key');

    // Delete object from S3 (idempotent)
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    // Delete metadata
    await remove({ pk: `ORG#${caller.orgId}`, sk: `FILE#${fileId}` });
    return noContent();
  } catch (err: any) {
    return serverError('Failed to delete file', { error: err?.message });
  }
}, { component: 'files.remove' });


