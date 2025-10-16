export type JsonBody = Record<string, unknown> | unknown[] | string | number | boolean | null;

// Standardized JSON response helpers for API Gateway Lambda proxy
export function json(statusCode: number, body: JsonBody, headers: Record<string, string> = {}) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json',
      // CORS headers for browser clients hitting API Gateway
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': '*',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  };
}

export const ok = (data: JsonBody) => json(200, data);
export const created = (data: JsonBody) => json(201, data);
export const noContent = () => ({
  statusCode: 204,
  headers: {
    // CORS headers for browser clients
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': '*',
  },
  body: '',
});
export const badRequest = (message: string, details?: unknown) => json(400, { message, details });
export const unauthorized = (message = 'Unauthorized') => json(401, { message });
export const forbidden = (message = 'Forbidden') => json(403, { message });
export const notFound = (message = 'Not Found') => json(404, { message });
export const conflict = (message = 'Conflict') => json(409, { message });
export const preconditionFailed = (message = 'Precondition Failed') => json(412, { message });
export const serverError = (message = 'Internal Server Error', details?: unknown) => json(500, { message, details });


