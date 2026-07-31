import { getSupabaseServerClient } from "./server";
import type { ChatTurn, ConversationHistoryRow, MessageMetrics } from "@/lib/types";

interface ConversationRecord {
  id: string;
  title: string;
  created_at: string;
}

interface MessageRecord {
  id: string;
  created_at: string;
}

export async function createConversation(title = "New conversation"): Promise<ConversationRecord> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("conversations")
    .insert({ title })
    .select("id, title, created_at")
    .single();

  if (error) throw error;
  return data as unknown as ConversationRecord;
}

export async function insertUserMessage(
  conversationId: string,
  content: string
): Promise<MessageRecord> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, role: "user", content })
    .select("id, created_at")
    .single();

  if (error) throw error;
  return data as unknown as MessageRecord;
}

export async function insertAssistantMessage(
  conversationId: string,
  model: string,
  content: string,
  metrics: MessageMetrics
): Promise<MessageRecord> {
  const supabase = getSupabaseServerClient();
  const { data, error: messageError } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, role: "assistant", model, content })
    .select("id, created_at")
    .single();

  if (messageError) throw messageError;
  const message = data as unknown as MessageRecord;

  const { error: metricsError } = await supabase.from("message_metrics").insert({
    message_id: message.id,
    model,
    input_tokens: metrics.inputTokens,
    output_tokens: metrics.outputTokens,
    cost_usd: metrics.costUsd,
    latency_ms: metrics.latencyMs,
  });

  if (metricsError) throw metricsError;

  return message;
}

export async function logEvent(
  level: "debug" | "info" | "warn" | "error",
  event: string,
  payload?: unknown
) {
  try {
    const supabase = getSupabaseServerClient();
    await supabase.from("logs").insert({ level, event, payload: payload ?? null });
  } catch {
    // Logging must never break the request path.
  }
}

export async function getOrCreateConversation(
  conversationId: string | null
): Promise<ConversationRecord> {
  if (conversationId) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("conversations")
      .select("id, title, created_at")
      .eq("id", conversationId)
      .maybeSingle();
    if (!error && data) return data as unknown as ConversationRecord;
  }
  return createConversation();
}

export async function fetchConversationHistory(conversationId: string): Promise<ChatTurn[]> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("messages")
    .select(
      "id, role, model, content, created_at, message_metrics(model, input_tokens, output_tokens, cost_usd, latency_ms)"
    )
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  // Rows arrive in chronological order: one user row, then zero or more
  // assistant rows (one per model) that answered it, then the next user row.
  // Group each run of assistant rows onto a single synthetic "assistant turn".
  const rows = (data ?? []) as unknown as ConversationHistoryRow[];
  const turns: ChatTurn[] = [];

  for (const row of rows) {
    if (row.role === "user") {
      turns.push({
        id: row.id,
        role: "user",
        content: row.content,
        createdAt: row.created_at,
      });
      continue;
    }

    let assistantTurn = turns[turns.length - 1];
    if (!assistantTurn || assistantTurn.role !== "assistant") {
      assistantTurn = {
        id: `${row.id}-group`,
        role: "assistant",
        content: "",
        createdAt: row.created_at,
        responses: [],
      };
      turns.push(assistantTurn);
    }

    const metricsRow = row.message_metrics?.[0];
    assistantTurn.responses = assistantTurn.responses ?? [];
    assistantTurn.responses.push({
      model: row.model ?? "unknown",
      content: row.content,
      status: "done",
      metrics: metricsRow
        ? {
            inputTokens: metricsRow.input_tokens,
            outputTokens: metricsRow.output_tokens,
            costUsd: metricsRow.cost_usd,
            latencyMs: metricsRow.latency_ms,
          }
        : undefined,
    });
  }

  return turns;
}
