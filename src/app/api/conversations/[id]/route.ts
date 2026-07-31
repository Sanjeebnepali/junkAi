import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import {
  HISTORY_SELECT_COLUMNS,
  mapRawQuestionsToHistory,
  type RawHistoryQuestion,
} from "@/lib/history-mapping";
import type { QuestionsResponse } from "@/lib/types";

// Reopening a history item whose conversationId is set replays the whole
// session it belongs to (oldest first, like the original chat), not just
// the one question clicked - that's what gives the bucket dropdown real
// sibling buckets to show. RLS on questions ("own questions only") scopes
// this the same way it scopes /api/questions - no extra ownership check
// needed beyond the .eq("conversation_id", id) filter below.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const user = await verifyAccessToken(token);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const client = createUserScopedClient(token);
    const { data, error } = await client
      .from("questions")
      .select(HISTORY_SELECT_COLUMNS)
      .eq("conversation_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .returns<RawHistoryQuestion[]>();

    if (error) {
      console.error("fetching conversation failed", error);
      return NextResponse.json({ error: "fetch_failed" }, { status: 500 });
    }

    const response: QuestionsResponse = { questions: mapRawQuestionsToHistory(data ?? []) };
    return NextResponse.json(response);
  } catch (error) {
    console.error("GET /api/conversations/[id] failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
