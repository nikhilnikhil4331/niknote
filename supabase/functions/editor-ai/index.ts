import { readLimitedJson, requireAIUser } from '../_shared/aiSecurity.ts';
import { corsFor, preflightResponse, forbiddenOriginResponse } from '../_shared/cors.ts';

// CORS is resolved per request by _shared/cors.ts. A module-level
// wildcard cannot express an allowlist: the header has to depend on the
// caller's Origin, so it is built inside the handler.

const NL = String.fromCharCode(10);

type EditorAIRequest = {
  action?: string;
  context?: string;
  text: string;
  instruction?: string;
  targetLanguage?: string;
};

function buildPrompts(body: EditorAIRequest): { system: string; user: string } {
  const context = typeof body.context === "string" && body.context ? `${NL}${NL}Context:${NL}${body.context}` : "";
  const text = String(body.text || "");
  if (body.action === "explain" || body.action === "custom") {
    return {
      system: `You are NikNote Asta Ultra AI — answer thoroughly, clearly, and helpfully using clean formatting when useful. Match the user's language (English, Hinglish, or Hindi).`,
      user: body.action === "explain"
        ? `Explain clearly step-by-step with intuitive examples and key takeaways:${NL}${NL}${text}${context}`
        : `${body.instruction ? String(body.instruction) + NL + NL : ""}${text}${context}`,
    };
  }
  const inlineSystem = "You are NikNote's inline writing assistant. Return clean, natural text directly without unnecessary filler. Preserve the user's language unless asked to translate.";
  switch (body.action) {
    case "improve": return { system: inlineSystem, user: `Improve clarity, flow, and impact:${NL}${NL}${text}${context}` };
    case "fix_grammar": return { system: inlineSystem, user: `Fix all grammar, spelling, and punctuation issues:${NL}${NL}${text}` };
    case "shorten": return { system: inlineSystem, user: `Make this concise while preserving every key point:${NL}${NL}${text}` };
    case "lengthen": return { system: inlineSystem, user: `Expand this thoughtfully with clear details and examples:${NL}${NL}${text}${context}` };
    case "continue": return { system: inlineSystem, user: `Continue writing naturally from where this stops:${NL}${NL}${text}${context}` };
    case "translate": return { system: inlineSystem, user: `Translate naturally into ${String(body.targetLanguage || "English")}:${NL}${NL}${text}` };
    case "summarize": return { system: inlineSystem, user: `Summarize clearly into key bullet points:${NL}${NL}${text}${context}` };
    default: return { system: inlineSystem, user: `${String(body.instruction || "Help with this text:")}${NL}${NL}${text}${context}` };
  }
}

Deno.serve(async (req) => {
  // Origin allowlist. A disallowed Origin gets 403 and no
  // Access-Control-Allow-Origin, so the browser never releases the body.
  const corsResult = corsFor(req);
  if (corsResult.rejected) return forbiddenOriginResponse(corsResult);
  const corsHeaders = corsResult.headers;

  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const parsed = await readLimitedJson(req, 64 * 1024);
  if (!parsed.ok) {
    return Response.json(
      { error: parsed.reason === 'too_large' ? 'Request body too large' : 'Invalid JSON body' },
      { status: parsed.reason === 'too_large' ? 413 : 400, headers: corsHeaders }
    );
  }
  const bodyValue = parsed.value;
  if (!bodyValue || typeof bodyValue !== 'object' || Array.isArray(bodyValue)) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: corsHeaders });
  }
  const body = bodyValue as Record<string, unknown>;
  if (typeof body.text !== "string" || !body.text.trim() || body.text.length > 24000) {
    return Response.json({ error: "Text is required or too large" }, { status: 400, headers: corsHeaders });
  }
  if (typeof body.context === 'string' && body.context.length > 24000) {
    return Response.json({ error: "Context is too large" }, { status: 400, headers: corsHeaders });
  }
  if (typeof body.instruction === 'string' && body.instruction.length > 4000) {
    return Response.json({ error: "Instruction is too large" }, { status: 400, headers: corsHeaders });
  }
  const promptBody: EditorAIRequest = {
    text: body.text,
    action: typeof body.action === 'string' ? body.action : undefined,
    context: typeof body.context === 'string' ? body.context : undefined,
    instruction: typeof body.instruction === 'string' ? body.instruction : undefined,
    targetLanguage: typeof body.targetLanguage === 'string' ? body.targetLanguage : undefined,
  };

  const authorization = await requireAIUser(req, corsHeaders);
  if ('response' in authorization) return authorization.response;

  const larprouterKey = (req.headers.get("x-larprouter-key") || Deno.env.get("LARPROUTER_API_KEY") || Deno.env.get("VITE_LARPROUTER_KEY") || "").trim();
  const larprouterBaseUrl = (Deno.env.get("LARPROUTER_BASE_URL") || "https://larprouter.com/v1").replace(/\/+$/, "");
  const groqKey = req.headers.get("x-groq-key") || Deno.env.get("GROQ_API_KEY") || Deno.env.get("VITE_GROQ_KEY") || "";
  const geminiKey = req.headers.get("x-gemini-key") || Deno.env.get("GEMINI_API_KEY") || Deno.env.get("VITE_GEMINI_KEY") || "";
  const openaiKey = req.headers.get("x-openai-key") || Deno.env.get("OPENAI_API_KEY") || "";
  const lovableKey = Deno.env.get("LOVABLE_API_KEY") || "";

  const { system, user } = buildPrompts(promptBody);

  let upstream: Response | null = null;
  let isGemini = false;

  if (larprouterKey) {
    for (const model of ["deepseek-v4.1-flash", "glm-5.3-flash"]) {
      upstream = await fetch(`${larprouterBaseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${larprouterKey}` },
        signal: req.signal,
        body: JSON.stringify({
          model,
          stream: true,
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
      }).catch(() => null);
      if (upstream && upstream.ok) break;
      if (upstream && (upstream.status === 401 || upstream.status === 402)) break;
    }
  }

  if ((!upstream || !upstream.ok) && groqKey) {
    upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${groqKey}` },
      signal: req.signal,
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        stream: true,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    }).catch(() => null);
  }

  if ((!upstream || !upstream.ok) && geminiKey) {
    isGemini = true;
    upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: req.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
        }),
      }
    ).catch(() => null);
  }

  if ((!upstream || !upstream.ok) && (openaiKey || lovableKey)) {
    isGemini = false;
    const useLovable = Boolean(lovableKey);
    upstream = await fetch(
      useLovable ? "https://ai.gateway.lovable.dev/v1/chat/completions" : "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: useLovable
          ? { "Content-Type": "application/json", "Lovable-API-Key": lovableKey, "X-Lovable-AIG-SDK": "fetch" }
          : { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        signal: req.signal,
        body: JSON.stringify({
          model: useLovable ? "google/gemini-2.5-flash" : "gpt-4o-mini",
          stream: true,
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
      }
    ).catch(() => null);
  }

  if (!upstream || !upstream.ok || !upstream.body) {
    return Response.json({ error: "AI provider not configured in Supabase secrets; client /api/ai fallback active." }, { status: 503, headers: corsHeaders });
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      const extract = (raw: string) => {
        const line = raw.trim();
        if (!line.startsWith("data:")) return "";
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") return "";
        try {
          const parsed = JSON.parse(data);
          if (isGemini) {
            return (parsed?.candidates?.[0]?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || "").join("");
          }
          return parsed?.choices?.[0]?.delta?.content || "";
        } catch {
          return "";
        }
      };
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(NL);
          buffer = lines.pop() || "";
          for (const l of lines) {
            const piece = extract(l);
            if (piece) controller.enqueue(encoder.encode(piece));
          }
        }
        buffer += decoder.decode();
        if (buffer.trim()) {
          const piece = extract(buffer);
          if (piece) controller.enqueue(encoder.encode(piece));
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => undefined);
    },
  });

  return new Response(stream, {
    headers: {
      ...corsHeaders,
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
