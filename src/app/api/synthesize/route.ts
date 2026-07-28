import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    return NextResponse.json({ error: "not_implemented" }, { status: 501 });
  } catch (error) {
    console.error("POST /api/synthesize failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
