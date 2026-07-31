import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  createConversation,
  fetchConversationHistory,
} from "@/lib/supabase/persistence";

export const runtime = "nodejs";

// Returns the most recently active conversation (creating one if none
// exist yet) along with its full message history, for hydrating the UI.
export async function GET(request: NextRequest) {
  const idParam = request.nextUrl.searchParams.get("id");

  try {
    const supabase = getSupabaseServerClient();

    let conversationId = idParam;
    if (!conversationId) {
      const { data } = await supabase
        .from("conversations")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      conversationId = (data as unknown as { id: string } | null)?.id ?? null;
    }

    if (!conversationId) {
      const created = await createConversation();
      return NextResponse.json({ conversationId: created.id, turns: [] });
    }

    const turns = await fetchConversationHistory(conversationId);
    return NextResponse.json({ conversationId, turns });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load conversation." },
      { status: 500 }
    );
  }
}

// Starts a brand-new conversation.
export async function POST() {
  try {
    const created = await createConversation();
    return NextResponse.json({ conversationId: created.id, turns: [] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create conversation." },
      { status: 500 }
    );
  }
}
