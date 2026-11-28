import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { authorizeInbox } from "@/lib/inbox-auth";

export const runtime = "nodejs";

// GET /api/accounts/:id/inbox -> daftar email (tanpa isi lengkap)
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const auth = await authorizeInbox(req, params.id);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await getSupabase()
    .from("received_emails")
    .select("id, sender, recipient, subject, received_at")
    .eq("inbox_id", params.id)
    .order("received_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: "Gagal mengambil email" }, { status: 500 });

  const { data: inbox } = await getSupabase()
    .from("temporary_inboxes")
    .select("address, expires_at, status")
    .eq("id", params.id)
    .single();

  return NextResponse.json({ address: inbox?.address, expiresAt: inbox?.expires_at, status: inbox?.status, emails: data });
}
