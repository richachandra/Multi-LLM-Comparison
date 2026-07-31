import type { MessageMetrics, OpenRouterModel } from "@/lib/types";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

// Curated fallback list used if the live /models call fails (e.g. missing
// API key at build time, or a transient OpenRouter outage).
export const CURATED_FALLBACK_MODELS: OpenRouterModel[] = [
  { id: "openai/gpt-4o", name: "GPT-4o" },
  { id: "openai/gpt-4o-mini", name: "GPT-4o mini" },
  { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 Sonnet" },
  { id: "anthropic/claude-3.5-haiku", name: "Claude 3.5 Haiku" },
  { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash" },
  { id: "google/gemini-pro-1.5", name: "Gemini 1.5 Pro" },
  { id: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B Instruct" },
  { id: "mistralai/mistral-large-2411", name: "Mistral Large" },
  { id: "deepseek/deepseek-chat", name: "DeepSeek Chat" },
  { id: "qwen/qwen-2.5-72b-instruct", name: "Qwen 2.5 72B Instruct" },
];

let modelsCache: { data: OpenRouterModel[]; fetchedAt: number } | null = null;
const MODELS_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

export async function fetchAvailableModels(): Promise<OpenRouterModel[]> {
  if (modelsCache && Date.now() - modelsCache.fetchedAt < MODELS_CACHE_TTL_MS) {
    return modelsCache.data;
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return CURATED_FALLBACK_MODELS;

  try {
    const res = await fetch(`${OPENROUTER_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      // Models list changes rarely; let Next cache it too.
      next: { revalidate: 1800 },
    });
    if (!res.ok) return CURATED_FALLBACK_MODELS;

    const json = await res.json();
    const models: OpenRouterModel[] = (json?.data ?? []).map(
      (m: { id: string; name?: string; context_length?: number; pricing?: { prompt?: string; completion?: string } }) => ({
        id: m.id,
        name: m.name ?? m.id,
        context_length: m.context_length,
        pricing: m.pricing,
      })
    );

    if (models.length === 0) return CURATED_FALLBACK_MODELS;

    modelsCache = { data: models, fetchedAt: Date.now() };
    return models;
  } catch {
    return CURATED_FALLBACK_MODELS;
  }
}

export interface ChatMessageInput {
  role: "user" | "assistant" | "system";
  content: string;
}

interface StreamCompletionResult {
  content: string;
  metrics: MessageMetrics;
}

/**
 * Streams a single model's chat completion from OpenRouter, invoking
 * `onDelta` with each incremental text chunk. Usage accounting is requested
 * inline (`usage: { include: true }`) so token/cost data arrives in the
 * final SSE chunk instead of requiring a separate /generation lookup.
 */
export async function streamChatCompletion(
  model: string,
  messages: ChatMessageInput[],
  onDelta: (delta: string) => void,
  signal?: AbortSignal
): Promise<StreamCompletionResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured on the server.");
  }

  const startedAt = Date.now();

  const res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
      "X-Title": "Multi-LLM Comparison",
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      usage: { include: true },
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const errorText = await res.text().catch(() => res.statusText);
    throw new Error(`OpenRouter error (${res.status}): ${errorText.slice(0, 300)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let usage: { prompt_tokens?: number; completion_tokens?: number; cost?: number } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === "[DONE]") continue;

      let json: {
        choices?: { delta?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
      };
      try {
        json = JSON.parse(dataStr);
      } catch {
        continue;
      }

      const delta = json?.choices?.[0]?.delta?.content;
      if (delta) {
        content += delta;
        onDelta(delta);
      }
      if (json?.usage) {
        usage = json.usage;
      }
    }
  }

  const latencyMs = Date.now() - startedAt;

  return {
    content,
    metrics: {
      inputTokens: usage?.prompt_tokens ?? null,
      outputTokens: usage?.completion_tokens ?? null,
      costUsd: usage?.cost ?? null,
      latencyMs,
    },
  };
}
