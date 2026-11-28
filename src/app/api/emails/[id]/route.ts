import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { authorizeInbox } from "@/lib/inbox-auth";
import { fetchReceivedEmailBody } from "@/lib/resend";
import { sanitizeEmailHtml } from "@/lib/sanitize";

export const runtime = "nodejs";

async function loadEmailForAuth(req: Request, emailId: string) {
  const { data: email } = await getSupabase()
    .from("received_emails")
    .select("*")
    .eq("id", emailId)
    .maybeSingle();
  if (!email) return { ok: false as const, status: 404, error: "Email tidak ditemukan" };
  const auth = await authorizeInbox(req, email.inbox_id);
  if (!auth.ok) return { ok: false as const, status: 404, error: "Email tidak ditemukan" };
  return { ok: true as const, email };
}

// GET /api/emails/:id -> detail email (HTML sudah disanitasi)
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const result = await loadEmailForAuth(req, params.id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  let { email } = result;

  // Jika isi belum diambil dari Resend (webhook hanya membawa metadata), ambil sekarang.
  if (!email.body_fetched) {
    try {
      const body = await fetchReceivedEmailBody(email.resend_email_id);
      const { data: updated } = await getSupabase()
        .from("received_emails")
        .update({ html_body: body.html, text_body: body.text, body_fetched: true })
        .eq("id", email.id)
        .select("*")
        .single();
      if (updated) email = updated;
    } catch {
      // Biarkan kosong; klien bisa mencoba lagi nanti.
    }
  }

  return NextResponse.json({
    id: email.id,
    sender: email.sender,
    recipient: email.recipient,
    subject: email.subject,
    receivedAt: email.received_at,
    html: sanitizeEmailHtml(email.html_body),
    text: email.text_body ?? "",
  });
}

// DELETE /api/emails/:id
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const result = await loadEmailForAuth(req, params.id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const { error } = await getSupabase().from("received_emails").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: "Gagal menghapus" }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
