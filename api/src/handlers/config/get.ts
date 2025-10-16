import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import { ok, serverError } from '../../lib/response';
import { withLogging } from '../../lib/middleware/log';

const ssm = new SSMClient({});
const PARAM_NAME = process.env.FLAGS_PARAM_NAME || '/crm-lite/flags';

export const handler = withLogging(async () => {
  try {
    const res = await ssm.send(new GetParameterCommand({ Name: PARAM_NAME, WithDecryption: false }));
    const value = res.Parameter?.Value || '{}';
    const json = JSON.parse(value);
    return ok({ flags: json });
  } catch (err: any) {
    return serverError('Failed to load config flags', { error: err?.message });
  }
}, { component: 'config.get' });


