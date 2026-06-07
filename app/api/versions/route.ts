import { NextResponse } from "next/server";
import { listVersions } from "@/lib/gapAnalysis";

export async function GET() {
  try {
    const versions = listVersions();
    return NextResponse.json(versions);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
