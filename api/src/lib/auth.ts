// Extract useful fields from Cognito authorizer claims
// We expect the API Gateway event.requestContext.authorizer with JWT claims

export interface Caller {
  sub: string; // Cognito user id (subject)
  orgId: string; // Organization id encoded in custom claim or group
}

export function getCallerFromEvent(event: any): Caller | null {
  // Cognito JWT claims are located here when using a Cognito authorizer with JWT
  // Depending on mapping, this may be in event.requestContext.authorizer.claims or jwt.claims
  const claims =
    event?.requestContext?.authorizer?.jwt?.claims ||
    event?.requestContext?.authorizer?.claims ||
    null;

  if (!claims) return null;

  // sub is the unique user identifier in Cognito
  const sub = claims.sub as string | undefined;

  // orgId could be delivered via a custom:orgId claim, or inferred from group naming convention
  const orgId = (claims['custom:orgId'] as string | undefined) || (claims.orgId as string | undefined) || inferOrgFromGroups(claims);

  if (!sub || !orgId) return null;
  return { sub, orgId };
}

function inferOrgFromGroups(claims: Record<string, unknown>): string | undefined {
  // Handle multiple shapes for 'cognito:groups': array, plain string, or JSON string
  const raw = claims['cognito:groups'];

  let groups: string[] = [];
  if (Array.isArray(raw)) {
    groups = raw as string[];
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        groups = parsed as string[];
      } else if (typeof parsed === 'string') {
        groups = [parsed];
      } else {
        groups = [raw];
      }
    } catch {
      groups = raw.includes(',') ? raw.split(',').map(s => s.trim()) : [raw];
    }
  }

  for (const g of groups) {
    const m = /^ORG#([^:]+):/.exec(g);
    if (m) return m[1];
  }
  return undefined;
}


