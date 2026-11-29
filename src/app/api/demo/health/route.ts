import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo";
import { demoRuntimeSnapshot } from "@/lib/demo-runtime";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDemoMode()) {
    return NextResponse.json(
      { status: "unavailable", mode: "production" },
      { status: 404 },
    );
  }

  const { noteDemoRequest } = await import("@/lib/demo-runtime");
  noteDemoRequest();

  return NextResponse.json({
    status: "ok",
    mode: "demo",
    ...demoRuntimeSnapshot(),
  });
}
