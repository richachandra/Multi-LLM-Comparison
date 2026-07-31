"use client";

import { useState, useRef, useEffect } from "react";
import type { OpenRouterModel } from "@/lib/types";
import { gradientForModel, shortModelName } from "@/lib/modelDisplay";

export default function ModelPicker({
  models,
  selected,
  onChange,
}: {
  models: OpenRouterModel[];
  selected: string[];
  onChange: (models: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function toggle(id: string) {
    if (selected.includes(id)) {
      onChange(selected.filter((m) => m !== id));
    } else {
      onChange([...selected, id]);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-200 hover:border-indigo-300 transition-colors shadow-sm"
      >
        <span className="flex -space-x-1.5">
          {selected.slice(0, 4).map((m) => (
            <span
              key={m}
              className={`h-5 w-5 rounded-full border-2 border-white dark:border-slate-900 bg-gradient-to-br ${gradientForModel(m)}`}
            />
          ))}
        </span>
        {selected.length} model{selected.length === 1 ? "" : "s"} selected
        <span className="text-slate-400">▾</span>
      </button>

      {open && (
        <div className="absolute left-0 z-30 mt-2 w-80 max-h-96 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2">
          {models.map((model) => {
            const isSelected = selected.includes(model.id);
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => toggle(model.id)}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                  isSelected
                    ? "bg-indigo-50 dark:bg-indigo-950/60"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${gradientForModel(model.id)} shrink-0`}
                />
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-slate-700 dark:text-slate-200">
                    {model.name || shortModelName(model.id)}
                  </span>
                  <span className="block truncate text-[11px] text-slate-400">{model.id}</span>
                </span>
                {isSelected && <span className="text-indigo-500 text-sm">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
