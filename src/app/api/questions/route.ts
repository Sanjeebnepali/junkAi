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
import type { DeleteAllQuestionsResponse, QuestionsResponse } from "@/lib/types";

// Sidebar history depth - generous enough to browse, small enough to stay
// a single cheap request.
const HISTORY_LIMIT = 50;

export async function GET(request: Request) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const user = await verifyAccessToken(token);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // User-scoped client so RLS enforces "only this user's own questions" -
    // the same guarantee /api/ask relies on for writes.
    const client = createUserScopedClient(token);
    const { data, error } = await client
      .from("questions")
      .select(HISTORY_SELECT_COLUMNS)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT)
      .returns<RawHistoryQuestion[]>();

    if (error) {
      console.error("fetching question history failed", error);
      return NextResponse.json({ error: "fetch_failed" }, { status: 500 });
    }

    const response: QuestionsResponse = { questions: mapRawQuestionsToHistory(data ?? []) };
    return NextResponse.json(response);
  } catch (error) {
    console.error("GET /api/questions failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

// "Clear all" from the sidebar. Same soft delete as /api/questions/[id],
// just applied to every one of this user's not-yet-deleted questions at
// once - RLS still scopes it to their own rows, this just skips the id
// filter.
export async function DELETE(request: Request) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const user = await verifyAccessToken(token);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const client = createUserScopedClient(token);
    const { data, error } = await client
      .from("questions")
      .update({ deleted_at: new Date().toISOString() })
      .is("deleted_at", null)
      .select("id");

    if (error) {
      console.error("clearing question history failed", error);
      return NextResponse.json({ error: "delete_failed" }, { status: 500 });
    }

    const response: DeleteAllQuestionsResponse = {
      success: true,
      deletedCount: data?.length ?? 0,
    };
    return NextResponse.json(response);
  } catch (error) {
    console.error("DELETE /api/questions failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
