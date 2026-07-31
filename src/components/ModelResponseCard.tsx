"use client";

import type { ModelResponseState } from "@/lib/types";
import { gradientForModel, providerOf, shortModelName } from "@/lib/modelDisplay";
import MetricsPopover from "./MetricsPopover";

export default function ModelResponseCard({ response }: { response: ModelResponseState }) {
  const gradient = gradientForModel(response.model);

  return (
    <div className="flex-1 min-w-[260px] max-w-full rounded-2xl border border-slate-200/70 dark:border-slate-700/60 bg-white/70 dark:bg-slate-900/50 backdrop-blur-md shadow-sm shadow-slate-200/50 dark:shadow-none flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${gradient} shrink-0`}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
              {shortModelName(response.model)}
            </p>
            <p className="text-[11px] text-slate-400 truncate">{providerOf(response.model)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {response.status === "pending" && (
            <span className="text-[11px] text-slate-400">waiting…</span>
          )}
          {response.status === "streaming" && (
            <span className="flex items-center gap-1 text-[11px] text-indigo-400">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-pulse" />
              generating
            </span>
          )}
          <MetricsPopover metrics={response.metrics} />
        </div>
      </div>

      <div className="px-4 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words min-h-[3rem]">
        {response.status === "pending" ? (
          <ShimmerLines />
        ) : response.status === "error" ? (
          <p className="text-rose-500">{response.error ?? "This model failed to respond."}</p>
        ) : response.content ? (
          response.content
        ) : (
          <ShimmerLines />
        )}
      </div>
    </div>
  );
}

function ShimmerLines() {
  return (
    <div className="space-y-2 animate-pulse">
      <div className="h-3 rounded-full bg-gradient-to-r from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-700 w-[85%]" />
      <div className="h-3 rounded-full bg-gradient-to-r from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-700 w-[65%]" />
      <div className="h-3 rounded-full bg-gradient-to-r from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-700 w-[40%]" />
    </div>
  );
}
