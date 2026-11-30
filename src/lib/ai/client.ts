// ============================================================
// AI client injection point for every Phase 2 surface.
//
// Production resolves to `aiEngine` (the real gateway). Tests inject a
// deterministic fake, so no test asserts anything about a live model, network
// call or provider. Nothing here holds credentials: `aiEngine` is already
// responsible for user-scoped keys and server routing.
// ============================================================

import { streamAstaAI, type AstaMode } from '@/lib/aiEngine';

export interface AICompletionRequest {
  prompt: string;
  mode?: AstaMode;
  /** Optional context the caller wants recorded in the transcript for auditing. */
  context?: string;
}

export interface AICompletionResult {
  content: string;
  provider: string;
  model: string;
}

export interface AIClient {
  complete(request: AICompletionRequest, signal?: AbortSignal): Promise<AICompletionResult>;
}

/** The production client: delegates to the existing, audited gateway. */
export const gatewayAIClient: AIClient = {
  async complete({ prompt, mode, context }) {
    const result = await streamAstaAI({
      messages: [{ role: 'user', content: prompt }],
      mode: mode ?? 'auto',
      noteContext: context,
    });
    return { content: result.content, provider: result.provider, model: result.model };
  },
};

/** Deterministic client for tests. Echoes a stable marker so assertions are exact. */
export function createFakeAIClient(
  responder: (request: AICompletionRequest) => string = (request) => `fake:${request.prompt.slice(0, 40)}`,
): AIClient & { calls: AICompletionRequest[] } {
  const calls: AICompletionRequest[] = [];
  return {
    calls,
    async complete(request) {
      calls.push(request);
      return { content: responder(request), provider: 'fake', model: 'fake-model' };
    },
  };
}

let activeClient: AIClient = gatewayAIClient;

/** Swap the client. Returns a restore function so tests cannot leak state. */
export function setAIClient(client: AIClient): () => void {
  const previous = activeClient;
  activeClient = client;
  return () => {
    activeClient = previous;
  };
}

export function getAIClient(): AIClient {
  return activeClient;
}

/** Only for tests that want a guaranteed baseline. */
export function resetAIClient(): void {
  activeClient = gatewayAIClient;
}
