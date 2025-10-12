export async function handler() {
  // Minimal health response: allows uptime checks and quick diagnostics
  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ok: true, now: new Date().toISOString() }),
  };
}


