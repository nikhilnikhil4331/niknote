import { corsFor, preflightResponse, forbiddenOriginResponse } from '../_shared/cors.ts';
// The browser cannot choose the price or the owner of an order. Orders are
// persisted before Checkout opens so a captured payment can be recovered even
// when the browser never receives Razorpay's callback.
// CORS is resolved per request (see _shared/cors.ts). The header must
// depend on the caller's Origin, so it cannot be a module-level wildcard.

const prices: Record<string, number> = { weekly: 4900, monthly: 9900 };
const reply = (body: unknown, status: number, headers: Record<string, string>) =>
  Response.json(body, { status, headers });

Deno.serve(async (req: Request) => {
  const corsResult = corsFor(req);
  if (corsResult.rejected) return forbiddenOriginResponse(corsResult);
  const cors = corsResult.headers;

  if (req.method === 'OPTIONS') return preflightResponse(corsResult);

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const keyId = Deno.env.get('RAZORPAY_KEY_ID') || '';
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET') || '';
  const mode = keyId.startsWith('rzp_live_') ? 'live' : keyId.startsWith('rzp_test_') ? 'test' : 'unconfigured';

  // This reveals no credential or account data; it describes configuration,
  // not provider validation or bank settlement.
  if (req.method === 'GET') {
    return reply({ mode, configured: Boolean(supabaseUrl && anonKey && serviceKey && keySecret && mode === 'live') }, 200, cors);
  }
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405, cors);
  if (!supabaseUrl || !anonKey || !serviceKey || !keySecret || mode !== 'live') {
    return reply({ error: 'Live payments are not configured. No payment was attempted.' }, 503, cors);
  }

  try {
    const authorization = req.headers.get('Authorization') || '';
    if (!/^Bearer\s+\S+$/i.test(authorization)) return reply({ error: 'Unauthorized' }, 401, cors);
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
    });
    if (!userRes.ok) return reply({ error: 'Unauthorized' }, 401, cors);
    const user = await userRes.json();
    if (typeof user?.id !== 'string' || !user.id) return reply({ error: 'Unauthorized' }, 401, cors);

    const body = await req.json().catch(() => ({}));
    const planCode = typeof body?.planCode === 'string' ? body.planCode : '';
    const amount = prices[planCode];
    if (!Object.hasOwn(prices, planCode) || !amount) return reply({ error: 'Invalid plan code' }, 400, cors);

    const adminHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
    const since = new Date(Date.now() - 60_000).toISOString();
    const existingUrl = `${supabaseUrl}/rest/v1/checkout_orders?select=order_id&user_id=eq.${encodeURIComponent(user.id)}&created_at=gte.${encodeURIComponent(since)}&limit=5`;
    const existing = await fetch(existingUrl, { headers: adminHeaders });
    if (!existing.ok) return reply({ error: 'Checkout is temporarily unavailable. No payment was attempted.' }, 503, cors);
    const recentOrders = await existing.json();
    if (!Array.isArray(recentOrders)) return reply({ error: 'Checkout is temporarily unavailable. No payment was attempted.' }, 503, cors);
    if (recentOrders.length >= 5) return reply({ error: 'Too many checkout attempts. Please wait a minute.' }, 429, cors);

    const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount, currency: 'INR', receipt: `nik_${user.id.slice(0, 8)}_${Date.now()}`,
        notes: { user_id: user.id, plan_code: planCode },
      }),
    });
    if (!orderRes.ok) return reply({ error: 'Payment provider could not create an order. No payment was attempted.' }, 502, cors);
    const order = await orderRes.json();
    if (typeof order?.id !== 'string' || !/^order_[A-Za-z0-9]+$/.test(order.id) || order.amount !== amount || order.currency !== 'INR') {
      return reply({ error: 'Payment provider returned an invalid order. No payment was attempted.' }, 502, cors);
    }

    const saved = await fetch(`${supabaseUrl}/rest/v1/checkout_orders`, {
      method: 'POST',
      headers: { ...adminHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ order_id: order.id, user_id: user.id, plan_code: planCode, amount_paise: amount }),
    });
    if (!saved.ok) return reply({ error: 'Checkout is temporarily unavailable. No payment was attempted.' }, 503, cors);

    return reply({
      orderId: order.id, amount, currency: 'INR', keyId, planCode,
      planLabel: planCode === 'weekly' ? 'Weekly' : 'Monthly',
      userEmail: typeof user.email === 'string' ? user.email : '',
    }, 200, cors);
  } catch (error) {
    console.error('Order creation failed', error);
    return reply({ error: 'Checkout is temporarily unavailable. No payment was attempted.' }, 503, cors);
  }
});
