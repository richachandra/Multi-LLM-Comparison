"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ChatStreamEvent, ChatTurn, ModelResponseState, OpenRouterModel } from "@/lib/types";
import ModelPicker from "./ModelPicker";
import TurnRow from "./TurnRow";
import Composer from "./Composer";

const DEFAULT_MODEL_COUNT = 2;

export default function ChatShell() {
  const router = useRouter();
  const [models, setModels] = useState<OpenRouterModel[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const [modelsRes, convoRes] = await Promise.all([
        fetch("/api/models").then((r) => r.json()),
        fetch("/api/conversations").then((r) => r.json()),
      ]);
      if (cancelled) return;

      const fetchedModels: OpenRouterModel[] = modelsRes.models ?? [];
      setModels(fetchedModels);
      setSelectedModels(fetchedModels.slice(0, DEFAULT_MODEL_COUNT).map((m) => m.id));
      setConversationId(convoRes.conversationId ?? null);
      setTurns(convoRes.turns ?? []);
      setLoading(false);
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  async function handleNewConversation() {
    const res = await fetch("/api/conversations", { method: "POST" }).then((r) => r.json());
    setConversationId(res.conversationId ?? null);
    setTurns([]);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleSend(message: string) {
    if (selectedModels.length === 0) return;

    const userTurn: ChatTurn = {
      id: `local-user-${Date.now()}`,
      role: "user",
      content: message,
      createdAt: new Date().toISOString(),
    };
    const assistantTurn: ChatTurn = {
      id: `local-assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
      responses: selectedModels.map((model) => ({
        model,
        content: "",
        status: "pending",
      })),
    };

    setTurns((prev) => [...prev, userTurn, assistantTurn]);
    setSending(true);

    function updateResponse(model: string, patch: Partial<ModelResponseState>) {
      setTurns((prev) =>
        prev.map((t) => {
          if (t.id !== assistantTurn.id) return t;
          return {
            ...t,
            responses: (t.responses ?? []).map((r) =>
              r.model === model ? { ...r, ...patch } : r
            ),
          };
        })
      );
    }

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message, models: selectedModels }),
      });

      if (!res.body) throw new Error("No response stream from server.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const raw of events) {
          const line = raw.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          let event: ChatStreamEvent;
          try {
            event = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          switch (event.type) {
            case "conversation":
              setConversationId(event.conversationId);
              break;
            case "chunk":
              setTurns((prev) =>
                prev.map((t) => {
                  if (t.id !== assistantTurn.id) return t;
                  return {
                    ...t,
                    responses: (t.responses ?? []).map((r) =>
                      r.model === event.model
                        ? { ...r, status: "streaming", content: r.content + event.delta }
                        : r
                    ),
                  };
                })
              );
              break;
            case "model_done":
              updateResponse(event.model, { status: "done", metrics: event.metrics });
              break;
            case "model_error":
              updateResponse(event.model, { status: "error", error: event.error });
              break;
            case "done":
              break;
          }
        }
      }
    } catch (error) {
      for (const model of selectedModels) {
        updateResponse(model, {
          status: "error",
          error: error instanceof Error ? error.message : "Request failed.",
        });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-indigo-50 via-white to-pink-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-950/60 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center text-white text-sm font-semibold shrink-0">
            ✳
          </div>
          <h1 className="text-sm font-semibold text-slate-700 dark:text-slate-100 truncate">
            Multi-LLM Comparison
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <ModelPicker models={models} selected={selectedModels} onChange={setSelectedModels} />
          <button
            type="button"
            onClick={handleNewConversation}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:border-indigo-300 transition-colors"
          >
            New chat
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-500 dark:text-slate-400 hover:border-rose-300 hover:text-rose-500 transition-colors"
          >
            Log out
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-5">
        {loading ? (
          <p className="text-sm text-slate-400 text-center pt-10">Loading conversation…</p>
        ) : turns.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <p className="text-sm text-slate-400 text-center max-w-sm">
              Select a few models above and send a message — every response will
              stream in side by side so you can compare them.
            </p>
          </div>
        ) : (
          turns.map((turn) => <TurnRow key={turn.id} turn={turn} />)
        )}
      </div>

      <div className="px-4 sm:px-6 pb-5 pt-2">
        <Composer disabled={sending || selectedModels.length === 0} onSend={handleSend} />
      </div>
    </div>
  );
}
