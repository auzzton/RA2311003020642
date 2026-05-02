import { NextRequest, NextResponse } from "next/server";
import { Log } from "@/lib/serverLog";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { level, package: pkg, message } = body;

  try {
    const result = await Log(level, pkg, message);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "log failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
