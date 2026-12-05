// Paid handwriting tools use the same server-side vision gateway as NikAI.
// A valid user and active entitlement are checked here before any image is sent.
import { readLimitedJson } from '../_shared/aiSecurity.ts';
import { corsFor, preflightResponse, forbiddenOriginResponse } from '../_shared/cors.ts';
// CORS is resolved per request by _shared/cors.ts. A module-level
// wildcard cannot express an allowlist: the header has to depend on the
// caller's Origin, so it is built inside the handler.

const reply = (body: unknown, status: number, headers: Record<string, string>) =>
  Response.json(body, { status, headers });
const fonts = ['caveat', 'kalam', 'patrick-hand', 'shadows-into-light', 'indie-flower', 'dancing-script', 'architects-daughter', 'satisfy', 'gloria-hallelujah', 'covered-by-your-grace', 'rock-salt', 'reenie-beanie', 'homemade-apple', 'nothing-you-could-do', 'cedarville-cursive', 'la-belle-aurore'];
const inks = ['blue', 'black', 'red', 'green', 'purple', 'brown', 'teal', 'orange', 'pink', 'gold', 'navy', 'burgundy'];
const bounded = (value: unknown, low: number, high: number, fallback: number) => {
  const n = typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};

Deno.serve(async (req: Request) => {
  // Origin allowlist. A disallowed Origin gets 403 and no
  // Access-Control-Allow-Origin, so the browser never releases the body.
  const corsResult = corsFor(req);
  if (corsResult.rejected) return forbiddenOriginResponse(corsResult);
  const cors = corsResult.headers;

  if (req.method === 'OPTIONS') return preflightResponse(corsResult);
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405, cors);
  const url = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !anon || !service) return reply({ error: 'Handwriting service is temporarily unavailable.' }, 503, cors);
  try {
    const authorization = req.headers.get('Authorization') || '';
    if (!/^Bearer\s+\S+$/i.test(authorization)) return reply({ error: 'Please sign in first.' }, 401, cors);
    const userRes = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: authorization } });
    if (!userRes.ok) return reply({ error: 'Please sign in first.' }, 401, cors);
    const user = await userRes.json();
    if (typeof user?.id !== 'string' || !user.id) return reply({ error: 'Please sign in first.' }, 401, cors);
    const adminHeaders = { apikey: service, Authorization: `Bearer ${service}` };
    const entitlement = await fetch(`${url}/rest/v1/user_subscriptions?select=status,current_period_end&user_id=eq.${encodeURIComponent(user.id)}&status=eq.active&current_period_end=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`, { headers: adminHeaders });
    if (!entitlement.ok) return reply({ error: 'Could not check premium access. Please try again.' }, 503, cors);
    const subscriptions = await entitlement.json();
    if (!Array.isArray(subscriptions) || !subscriptions.length) return reply({ error: 'An active Premium pass is required.' }, 403, cors);

    const parsedBody = await readLimitedJson(req, 4 * 1024 * 1024);
    if (!parsedBody.ok) return reply({ error: parsedBody.reason === 'too_large' ? 'Request body too large.' : 'Invalid request body.' }, parsedBody.reason === 'too_large' ? 413 : 400, cors);
    const bodyValue = parsedBody.value;
    if (!bodyValue || typeof bodyValue !== 'object' || Array.isArray(bodyValue)) {
      return reply({ error: 'Invalid handwriting request.' }, 400, cors);
    }
    const body = bodyValue as Record<string, unknown>;
    const kind = body.kind;
    const image = body?.imageBase64;
    if (kind !== 'style' && kind !== 'ocr') return reply({ error: 'Invalid handwriting request.' }, 400, cors);
    if (typeof image !== 'string' || image.length > 3_500_000 || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(image)) {
      return reply({ error: 'Please upload a supported image under 2.5 MB after resizing.' }, 400, cors);
    }

    const rateCheck = await fetch(`${url}/rest/v1/rpc/reserve_handwriting_request`, {
      method: 'POST', headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ _user_id: user.id, _endpoint: `handwriting-vision-${kind}` }),
    });
    if (!rateCheck.ok) return reply({ error: 'Handwriting service is temporarily unavailable.' }, 503, cors);
    const allowed = await rateCheck.json();
    if (allowed === false) return reply({ error: 'Handwriting limit reached. Please try again later.' }, 429, cors);
    if (allowed !== true) return reply({ error: 'Handwriting service is temporarily unavailable.' }, 503, cors);

    const instruction = kind === 'ocr'
      ? 'Read the handwriting in this image. Preserve line breaks and do not invent unclear words. Use [?] for uncertain words. Return only JSON: {"extractedText":"...", "lines":["..."], "confidence":0.0, "warnings":[], "success":true}. If nothing is readable, return success false and an empty string.'
      : `Estimate the closest handwriting style from this photo. This is a visual approximation, not a forensic measurement. Choose suggestedFont from: ${fonts.join(', ')}. Return only JSON with suggestedFont, fontSize (14-40), lineSpacing (24-60), wordSpacing (2-12), inkColor, slant (-15 to 15), strokeThickness (0.5-3), penPressureFeel (0.1-1 visual estimate), baselineJitterAmount (0-5), letterSpacingVariation (0-3), analysisNotes, confidence (0-1), and qualityWarning (string or null).`;
    const gateway = await fetch('https://www.niknote.online/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: authorization }, signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: 'astra-vision', mode: 'vision', stream: false,
        messages: [
          { role: 'system', content: 'Return the requested JSON object only, without markdown or commentary.' },
          { role: 'user', content: instruction, images: [{ dataUrl: image }] },
        ],
      }),
    });
    if (!gateway.ok) return reply({ error: 'AI vision is temporarily unavailable. Please try again.' }, 503, cors);
    const result = await gateway.json();
    if (typeof result?.content !== 'string') return reply({ error: 'AI vision returned an unreadable result. Please try again.' }, 502, cors);
    const text = result.content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    let parsedValue: unknown;
    try { parsedValue = JSON.parse(text); } catch { return reply({ error: 'AI vision returned an unreadable result. Please try again.' }, 502, cors); }
    if (!parsedValue || typeof parsedValue !== 'object' || Array.isArray(parsedValue)) return reply({ error: 'AI vision returned an unreadable result. Please try again.' }, 502, cors);
    const parsed = parsedValue as Record<string, unknown>;

    if (kind === 'ocr') {
      const extractedText = typeof parsed.extractedText === 'string' ? parsed.extractedText.slice(0, 50_000) : '';
      const modelLines = Array.isArray(parsed.lines) ? parsed.lines.filter((v: unknown) => typeof v === 'string').map((v: string) => v.slice(0, 5000)).slice(0, 1000) : [];
      const lines = modelLines.length ? modelLines : extractedText.split('\n');
      const warnings = Array.isArray(parsed.warnings) ? parsed.warnings.filter((v: unknown) => typeof v === 'string').slice(0, 10) : [];
      const success = parsed.success !== false && Boolean(extractedText.trim());
      return reply({ extractedText, lines, warnings, confidence: bounded(parsed.confidence, 0, 1, 0), success,
        ...(success ? {} : { error: 'No readable handwriting was found. Try a clearer image.', shouldRetry: true }) }, 200, cors);
    }

    if (typeof parsed.suggestedFont !== 'string' || !fonts.includes(parsed.suggestedFont) || typeof parsed.analysisNotes !== 'string') {
      return reply({ error: 'AI vision could not find a usable style. Try a clearer image.' }, 502, cors);
    }
    const font = parsed.suggestedFont;
    const ink = typeof parsed.inkColor === 'string' && inks.includes(parsed.inkColor) ? parsed.inkColor : 'blue';
    const drift = bounded(parsed.baselineJitterAmount, 0, 5, 1);
    return reply({
      suggestedFont: font, fontSize: bounded(parsed.fontSize, 14, 40, 24),
      lineSpacing: bounded(parsed.lineSpacing, 24, 60, 32), wordSpacing: bounded(parsed.wordSpacing, 2, 12, 4),
      inkColor: ink, slant: bounded(parsed.slant, -15, 15, 0), strokeThickness: bounded(parsed.strokeThickness, 0.5, 3, 1),
      penPressureFeel: bounded(parsed.penPressureFeel, 0.1, 1, 0.5), baselineJitter: drift > 0.5,
      baselineJitterAmount: drift, strokeRandomness: true, letterSpacingVariation: bounded(parsed.letterSpacingVariation, 0, 3, 0),
      analysisNotes: typeof parsed.analysisNotes === 'string' ? parsed.analysisNotes.slice(0, 1000) : 'This is an approximate visual match.',
      confidence: bounded(parsed.confidence, 0, 1, 0), qualityWarning: typeof parsed.qualityWarning === 'string' ? parsed.qualityWarning.slice(0, 500) : null,
    }, 200, cors);
  } catch (error) {
    console.error('Handwriting vision request failed', error);
    return reply({ error: 'Handwriting service is temporarily unavailable. Please try again.' }, 503, cors);
  }
});
