import { v4 as uuid } from 'uuid';

export interface WithLoggingOptions {
  component?: string;
}

// Wraps a Lambda handler to emit structured JSON logs and propagate a trace id.
export function withLogging<TEvent = any, TResult = any>(
  handler: (event: TEvent) => Promise<TResult>,
  options: WithLoggingOptions = {}
) {
  return async function wrapped(event: any): Promise<any> {
    const start = Date.now();
    const traceId =
      event?.headers?.['x-trace-id'] ||
      event?.headers?.['X-Trace-Id'] ||
      event?.requestContext?.requestId ||
      uuid();

    const base = {
      traceId,
      component: options.component || 'handler',
      requestId: event?.requestContext?.requestId,
      method: event?.requestContext?.http?.method || event?.httpMethod,
      path: event?.requestContext?.http?.path || event?.path,
    };

    // Log entry
    console.log(JSON.stringify({ level: 'info', msg: 'request.start', ...base }));

    try {
      const result = await handler(event);
      // Inject trace id header into response
      if (result && typeof result === 'object') {
        result.headers = { ...(result.headers || {}), 'X-Trace-Id': traceId };
      }
      console.log(
        JSON.stringify({ level: 'info', msg: 'request.end', ...base, durationMs: Date.now() - start })
      );
      return result;
    } catch (err: any) {
      console.error(
        JSON.stringify({ level: 'error', msg: 'request.error', ...base, durationMs: Date.now() - start, error: err?.message })
      );
      throw err;
    }
  };
}


