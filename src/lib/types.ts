export type ChatRole = "user" | "assistant";

export interface OpenRouterModel {
  id: string;
  name: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

export interface MessageMetrics {
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  latencyMs: number | null;
}

export interface ModelResponseState {
  model: string;
  content: string;
  status: "pending" | "streaming" | "done" | "error";
  error?: string;
  metrics?: MessageMetrics;
}

export interface ChatTurn {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  // Present only on assistant turns (one entry per model that responded to this turn)
  responses?: ModelResponseState[];
}

export interface ConversationHistoryRow {
  id: string;
  role: ChatRole;
  model: string | null;
  content: string;
  created_at: string;
  message_metrics?: {
    model: string;
    input_tokens: number | null;
    output_tokens: number | null;
    cost_usd: number | null;
    latency_ms: number | null;
  }[];
}

export type ChatStreamEvent =
  | { type: "chunk"; model: string; delta: string }
  | { type: "model_done"; model: string; metrics: MessageMetrics }
  | { type: "model_error"; model: string; error: string }
  | { type: "conversation"; conversationId: string; userMessageId: string }
  | { type: "done" };
