import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import type { HistoryQuestion, QuestionsResponse } from "@/lib/types";

// Sidebar history depth - generous enough to browse, small enough to stay
// a single cheap request.
const HISTORY_LIMIT = 50;

interface RawAnswer {
  id: string;
  text: string;
  is_synthesized: boolean;
  status: "accepted" | "rejected" | "superseded";
  created_at: string;
  source_provider: "internal_synthesis" | "mesh_api" | "gemini_direct" | null;
}

interface RawQuestion {
  id: string;
  text: string;
  category: string | null;
  created_at: string;
  is_shareable: boolean;
  answers: RawAnswer[];
}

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
      .select(
        "id, text, category, created_at, is_shareable, answers(id, text, is_synthesized, status, created_at, source_provider)",
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT)
      .returns<RawQuestion[]>();

    if (error) {
      console.error("fetching question history failed", error);
      return NextResponse.json({ error: "fetch_failed" }, { status: 500 });
    }

    const questions: HistoryQuestion[] = (data ?? []).map((question) => ({
      id: question.id,
      text: question.text,
      category: question.category,
      createdAt: question.created_at,
      isShareable: question.is_shareable,
      answers: [...question.answers]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((answer) => ({
          id: answer.id,
          text: answer.text,
          isSynthesized: answer.is_synthesized,
          status: answer.status,
          createdAt: answer.created_at,
          sourceProvider: answer.source_provider,
        })),
    }));

    const response: QuestionsResponse = { questions };
    return NextResponse.json(response);
  } catch (error) {
    console.error("GET /api/questions failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
