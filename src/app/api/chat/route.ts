import { NextRequest } from "next/server";
import type { ChatMessageInput } from "@/lib/openrouter";
import { streamChatCompletion } from "@/lib/openrouter";
import {
  fetchConversationHistory,
  getOrCreateConversation,
  insertAssistantMessage,
  insertUserMessage,
  logEvent,
} from "@/lib/supabase/persistence";
import type { ChatStreamEvent, ChatTurn } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

// Each model keeps its own view of assistant history, falling back to
// another model's answer for turns it didn't itself respond to. This keeps
// per-model context roughly consistent while letting per-model divergence
// (fan-out, errors) not break subsequent turns. See README for rationale.
function buildHistoryForModel(turns: ChatTurn[], model: string): ChatMessageInput[] {
  const messages: ChatMessageInput[] = [];
  for (const turn of turns) {
    if (turn.role === "user") {
      messages.push({ role: "user", content: turn.content });
      continue;
    }
    const responses = turn.responses ?? [];
    const own = responses.find((r) => r.model === model && r.status === "done");
    const fallback = responses.find((r) => r.status === "done");
    const chosen = own ?? fallback;
    if (chosen) {
      messages.push({ role: "assistant", content: chosen.content });
    }
  }
  return messages;
}

function sseEncode(event: ChatStreamEvent): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);
}

export async function POST(request: NextRequest) {
  let body: { conversationId?: string | null; message?: string; models?: string[] };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body." }), { status: 400 });
  }

  const { conversationId: incomingId, message, models } = body;

  if (!message || typeof message !== "string" || !message.trim()) {
    return new Response(JSON.stringify({ error: "message is required." }), { status: 400 });
  }
  if (!Array.isArray(models) || models.length === 0) {
    return new Response(JSON.stringify({ error: "At least one model must be selected." }), {
      status: 400,
    });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) => controller.enqueue(sseEncode(event));

      try {
        const conversation = await getOrCreateConversation(incomingId ?? null);
        const priorTurns = await fetchConversationHistory(conversation.id);
        const userMessage = await insertUserMessage(conversation.id, message);

        send({
          type: "conversation",
          conversationId: conversation.id,
          userMessageId: userMessage.id,
        });

        await Promise.allSettled(
          models.map(async (model) => {
            const history = buildHistoryForModel(priorTurns, model);
            history.push({ role: "user", content: message });

            try {
              const { content, metrics } = await streamChatCompletion(
                model,
                history,
                (delta) => send({ type: "chunk", model, delta })
              );

              await insertAssistantMessage(conversation.id, model, content, metrics);
              send({ type: "model_done", model, metrics });
            } catch (error) {
              const errorMessage =
                error instanceof Error ? error.message : "Unknown error from model.";
              await logEvent("error", "model_stream_failed", { model, error: errorMessage });
              send({ type: "model_error", model, error: errorMessage });
            }
          })
        );

        send({ type: "done" });
      } catch (error) {
        await logEvent("error", "chat_route_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        send({
          type: "model_error",
          model: "*",
          error: error instanceof Error ? error.message : "Unexpected server error.",
        });
        send({ type: "done" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
