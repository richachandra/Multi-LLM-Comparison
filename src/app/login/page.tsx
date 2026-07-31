"use client";

import { useRouter } from "next/navigation";
import { useState, FormEvent } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Incorrect PIN.");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-900 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-white/60 dark:border-white/10 bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl shadow-xl shadow-indigo-200/40 dark:shadow-none p-8 space-y-6"
      >
        <div className="text-center space-y-1">
          <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center text-white text-xl font-semibold shadow-lg shadow-purple-300/50">
            ✳
          </div>
          <h1 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
            Multi-LLM Comparison
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Enter your PIN to continue
          </p>
        </div>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="••••"
          className="w-full text-center text-2xl tracking-[0.5em] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-950/60 py-3 outline-none focus:ring-2 focus:ring-indigo-400 transition-shadow"
        />

        {error && (
          <p className="text-sm text-rose-500 text-center">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading || pin.length === 0}
          className="w-full rounded-xl bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white font-medium py-3 shadow-lg shadow-purple-300/40 hover:opacity-95 disabled:opacity-50 transition-opacity"
        >
          {loading ? "Checking..." : "Unlock"}
        </button>
      </form>
    </div>
  );
}
