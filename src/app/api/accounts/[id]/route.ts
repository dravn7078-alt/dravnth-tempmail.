import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { authorizeInbox } from "@/lib/inbox-auth";

export const runtime = "nodejs";

// DELETE /api/accounts/:id  -> hapus inbox beserta email-nya
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const auth = await authorizeInbox(req, params.id);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { error } = await getSupabase().from("temporary_inboxes").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: "Gagal menghapus" }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
