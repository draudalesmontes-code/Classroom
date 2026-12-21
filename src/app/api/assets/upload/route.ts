import { NextResponse } from "next/server";
import { getServices } from "@/lib/container";
import { appErrorToHttpStatus } from "@/lib/domain/result";
import { teacherContext } from "@/lib/teacher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to upload images." } }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Expected multipart form data." } },
      { status: 400 },
    );
  }

  const file = form.get("file");
  const deckId = form.get("deckId");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "No image file provided." } },
      { status: 400 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await getServices().assets.uploadImage({
    userId: session.teacher.id,
    deckId: typeof deckId === "string" && deckId ? deckId : undefined,
    filename: file.name || "image.png",
    claimedMime: file.type,
    bytes,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: appErrorToHttpStatus(result.error.code) });
  }

  return NextResponse.json(result.value, { status: 201 });
}
