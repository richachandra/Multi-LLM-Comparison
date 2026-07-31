"use client";

import type { ChatTurn } from "@/lib/types";
import ModelResponseCard from "./ModelResponseCard";

export default function TurnRow({ turn }: { turn: ChatTurn }) {
  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] rounded-2xl rounded-br-md bg-gradient-to-br from-indigo-500 to-purple-500 text-white px-4 py-2.5 text-sm shadow-md shadow-indigo-200/50 dark:shadow-none whitespace-pre-wrap break-words">
          {turn.content}
        </div>
      </div>
    );
  }

  const responses = turn.responses ?? [];
  return (
    <div className="flex flex-col md:flex-row gap-3 flex-wrap">
      {responses.map((response) => (
        <ModelResponseCard key={response.model} response={response} />
      ))}
    </div>
  );
}
