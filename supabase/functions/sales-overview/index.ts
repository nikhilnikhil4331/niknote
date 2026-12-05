import { corsFor, preflightResponse, forbiddenOriginResponse } from '../_shared/cors.ts';
// Read-only owner dashboard: validate an admin session or a user with the
// admin role before using service-role access to the verified ledger and leads.
// CORS is resolved per request (see _shared/cors.ts). The header must
// depend on the caller's Origin, so it cannot be a module-level wildcard.

const reply = (body: unknown, status: number, headers: Record<string, string>) =>
  Response.json(body, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });

Deno.serve(async (req: Request) => {
  const corsResult = corsFor(req);
  if (corsResult.rejected) return forbiddenOriginResponse(corsResult);
  const cors = corsResult.headers;

  if (req.method === 'OPTIONS') return preflightResponse(corsResult);
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405, cors);
  const url = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !anon || !service) return reply({ error: 'Sales dashboard unavailable' }, 503, cors);
  const adminHeaders = { apikey: service, Authorization: `Bearer ${service}` };

  try {
    let authorized = false;
    const token = req.headers.get('x-admin-token') || '';
    if (token && token.length <= 256) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
      const hex = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
      const response = await fetch(`${url}/rest/v1/admin_sessions?select=id&token_hash=eq.${hex}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`, { headers: adminHeaders });
      if (!response.ok) return reply({ error: 'Could not validate admin access' }, 503, cors);
      const rows = await response.json();
      authorized = Array.isArray(rows) && rows.length === 1;
    }
    if (!authorized) {
      const authorization = req.headers.get('Authorization') || '';
      if (/^Bearer\s+\S+$/i.test(authorization)) {
        const userRes = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: authorization } });
        if (userRes.ok) {
          const user = await userRes.json();
          if (typeof user?.id === 'string' && /^[a-f0-9-]{36}$/i.test(user.id)) {
            const roleRes = await fetch(`${url}/rest/v1/user_roles?select=id&user_id=eq.${encodeURIComponent(user.id)}&role=eq.admin&limit=1`, { headers: adminHeaders });
            if (!roleRes.ok) return reply({ error: 'Could not validate admin access' }, 503, cors);
            const roles = await roleRes.json();
            authorized = Array.isArray(roles) && roles.length === 1;
          }
        }
      }
    }
    if (!authorized) return reply({ error: 'Admin access required' }, 403, cors);
    const dataRes = await fetch(`${url}/rest/v1/rpc/sales_overview`, {
      method: 'POST', headers: { ...adminHeaders, 'Content-Type': 'application/json' }, body: '{}',
    });
    if (!dataRes.ok) return reply({ error: 'Sales dashboard unavailable' }, 503, cors);
    const data = await dataRes.json();
    if (!data || typeof data !== 'object' || !Array.isArray(data.recentLeads)) return reply({ error: 'Sales dashboard unavailable' }, 503, cors);
    return reply(data, 200, cors);
  } catch {
    return reply({ error: 'Sales dashboard unavailable' }, 503, cors);
  }
});
