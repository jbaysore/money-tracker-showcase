import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  createBucket,
  mergeBucket,
  renameBucket,
  setBucketArchived,
} from "@/lib/category-manager";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isLoggedInFromRequestHeaders())) {
    return NextResponse.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");
  const name = String(formData.get("name") ?? "");
  const target = String(formData.get("target") ?? "");

  try {
    switch (intent) {
      case "create":
        createBucket(name);
        break;
      case "rename":
        renameBucket(name, target);
        break;
      case "merge":
        mergeBucket(name, target);
        break;
      case "archive":
        setBucketArchived(name, true);
        break;
      case "restore":
        setBucketArchived(name, false);
        break;
      default:
        return NextResponse.json(
          { ok: false, error: "Unknown bucket action." },
          { status: 400 },
        );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update bucket.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
