import { getCallerFromEvent } from '../../lib/auth';
import { withLogging } from '../../lib/middleware/log';
import { badRequest, ok, serverError, unauthorized } from '../../lib/response';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3 = new S3Client({});

export const handler = withLogging(async (event: any) => {
  const caller = getCallerFromEvent(event);
  if (!caller) return unauthorized();
  try {
    const qs = event?.queryStringParameters || {};
    const key = qs.key as string | undefined;
    if (!key) return badRequest('Missing key');
    const bucket = process.env.BUCKET_NAME as string;
    if (!bucket) return serverError('Missing BUCKET_NAME env');

    // Optionally, we could validate org prefix in key: `org/<orgId>/...`
    // This ensures callers cannot access other orgs' objects.
    if (!key.startsWith(`org/${caller.orgId}/`)) return badRequest('Invalid key for this org');

    const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 300 });
    return ok({ url, expiresIn: 300 });
  } catch (err: any) {
    return serverError('Failed to create get presigned URL', { error: err?.message });
  }
}, { component: 'files.presignGet' });


