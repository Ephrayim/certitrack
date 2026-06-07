import { NextRequest, NextResponse } from "next/server";
import { runGapAnalysis } from "@/lib/gapAnalysis";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { held, target, domain } = body;

    if (!held || !Array.isArray(held) || held.length === 0) {
      return NextResponse.json({ error: "held must be a non-empty array of version ids" }, { status: 400 });
    }
    if (!target || typeof target !== "string") {
      return NextResponse.json({ error: "target must be a version id string" }, { status: 400 });
    }

    const result = runGapAnalysis(held, target, domain);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
