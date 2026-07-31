import { NextResponse } from "next/server";
import { fetchAvailableModels } from "@/lib/openrouter";

export const runtime = "nodejs";

export async function GET() {
  const models = await fetchAvailableModels();
  return NextResponse.json({ models });
}
