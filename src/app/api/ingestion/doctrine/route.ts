import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/supabase/auth-guard";

const STORAGE_BUCKET = "doctrine-pdfs";

export async function DELETE(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return auth.response;
  }
  const { adminSupabase } = auth;

  const { searchParams } = new URL(request.url);
  const docId = searchParams.get("id")?.trim();
  if (!docId) {
    return NextResponse.json(
      { error: "Missing doc id query parameter." },
      { status: 400 },
    );
  }

  const { data: existingDoc, error: fetchError } = await adminSupabase
    .from("doctrine_docs")
    .select("id, file_path")
    .eq("id", docId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }
  if (!existingDoc) {
    return NextResponse.json(
      { error: "Doctrine document not found." },
      { status: 404 },
    );
  }

  const { error: deleteError } = await adminSupabase
    .from("doctrine_docs")
    .delete()
    .eq("id", docId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  if (existingDoc.file_path) {
    await adminSupabase.storage
      .from(STORAGE_BUCKET)
      .remove([existingDoc.file_path]);
  }

  return NextResponse.json({ deletedId: docId });
}
