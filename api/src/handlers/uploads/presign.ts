import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, ok, serverError, unauthorized } from '../../lib/response';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { z } from 'zod';
import { v4 as uuid } from 'uuid';

const s3 = new S3Client({});
const schema = z.object({ contentType: z.string().min(1) });

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();

  try {
    const body = JSON.parse(event.body || '{}');
    const input = schema.parse(body);
    const bucket = process.env.BUCKET_NAME as string;
    if (!bucket) return serverError('Missing BUCKET_NAME env');

    // Use a namespaced key per org to avoid collisions and ease lifecycle policies
    const fileId = uuid();
    const key = `org/${caller.orgId}/files/${fileId}`;

    // Generate a PUT presigned URL valid for 900 seconds
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: input.contentType,
    });
    const url = await getSignedUrl(s3, command, { expiresIn: 900 });

    return ok({ url, key, fileId, expiresIn: 900 });
  } catch (err: any) {
    if (err?.name === 'ZodError') return badRequest('Invalid input', err.issues);
    return serverError('Failed to create presigned URL', { error: err?.message });
  }
}, { component: 'uploads.presign' });


