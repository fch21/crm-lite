export async function handler() {
  // Minimal health response: allows uptime checks and quick diagnostics
  return {
    statusCode: 200,
    headers: {
      'content-type': 'application/json',
      // CORS for browser clients
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': '*',
    },
    body: JSON.stringify({ ok: true, now: new Date().toISOString() }),
  };
}


