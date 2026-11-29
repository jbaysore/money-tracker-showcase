import { NextResponse } from "next/server";
import { isLoggedInFromRequestHeaders } from "@/lib/session";
import {
  createCategory,
  mergeCategory,
  renameCategory,
  setCategoryArchived,
  setCategoryBucket,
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
  const bucket = String(formData.get("bucket") ?? "");

  try {
    switch (intent) {
      case "create":
        createCategory(name, bucket);
        break;
      case "set-bucket":
        setCategoryBucket(name, bucket);
        break;
      case "rename":
        renameCategory(name, target);
        break;
      case "merge":
        mergeCategory(name, target);
        break;
      case "archive":
        setCategoryArchived(name, true);
        break;
      case "restore":
        setCategoryArchived(name, false);
        break;
      default:
        return NextResponse.json(
          { ok: false, error: "Unknown category action." },
          { status: 400 },
        );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update category.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
