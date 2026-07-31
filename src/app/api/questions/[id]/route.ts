import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import type {
  DeleteQuestionResponse,
  UpdateQuestionRequestBody,
  UpdateQuestionResponse,
} from "@/lib/types";

export async function PATCH(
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
    const body = (await request.json()) as Partial<UpdateQuestionRequestBody>;
    if (typeof body.isShareable !== "boolean") {
      return NextResponse.json(
        { error: "missing_is_shareable" },
        { status: 400 },
      );
    }

    // User-scoped client so RLS's "Users can update their own questions"
    // policy is what actually enforces ownership here, not app logic.
    const client = createUserScopedClient(token);
    const { data, error } = await client
      .from("questions")
      .update({ is_shareable: body.isShareable })
      .eq("id", id)
      .select("id, is_shareable")
      .maybeSingle();

    if (error) {
      console.error("updating question shareable flag failed", error);
      return NextResponse.json({ error: "update_failed" }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "question_not_found" }, { status: 404 });
    }

    const response: UpdateQuestionResponse = {
      success: true,
      questionId: data.id,
      isShareable: data.is_shareable,
    };
    return NextResponse.json(response);
  } catch (error) {
    console.error("PATCH /api/questions/[id] failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

export async function DELETE(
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

    // Soft delete only - deleted_at already drives both the history list
    // (see /api/questions) and match_questions() (see /api/ask), so this
    // just stops the question being shown to its owner or reused for future
    // synthesis. The row itself stays, since other students may already
    // have received an answer built from it - that provenance can't be
    // un-given, only stopped from happening again.
    const client = createUserScopedClient(token);
    const { data, error } = await client
      .from("questions")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("deleting question failed", error);
      return NextResponse.json({ error: "delete_failed" }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "question_not_found" }, { status: 404 });
    }

    const response: DeleteQuestionResponse = { success: true, questionId: data.id };
    return NextResponse.json(response);
  } catch (error) {
    console.error("DELETE /api/questions/[id] failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
