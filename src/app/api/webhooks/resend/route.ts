import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { verifyResendWebhook } from "@/lib/webhook-verify";
import { fetchReceivedEmailBody } from "@/lib/resend";

export const runtime = "nodejs";

type ResendEvent = {
  type: string;
  data: {
    email_id: string;
    from?: string;
    to?: string[];
    subject?: string;
  };
};

// "Nama <user@dravnth.my.id>" -> "user@dravnth.my.id"
function extractAddress(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match ? match[1] : value).trim().toLowerCase();
}

// POST /api/webhooks/resend
export async function POST(req: Request) {
  const raw = await req.text();

  let event: ResendEvent;
  try {
    event = verifyResendWebhook(raw, req.headers) as ResendEvent;
  } catch {
    return NextResponse.json({ error: "Signature tidak valid" }, { status: 400 });
  }

  if (event.type !== "email.received") return NextResponse.json({ ignored: true });

  const supabase = getSupabase();
  const recipients = [...new Set((event.data.to ?? []).map(extractAddress))];
  if (recipients.length === 0) return NextResponse.json({ stored: 0, reason: "no_recipient" });

  // Semua inbox aktif yang cocok dengan penerima (bisa lebih dari satu).
  const { data: inboxes, error: inboxError } = await supabase
    .from("temporary_inboxes")
    .select("id, address, expires_at")
    .in("address", recipients)
    .eq("status", "active");
  if (inboxError) return NextResponse.json({ error: "Database error" }, { status: 500 });

  const targets = (inboxes ?? []).filter((i) => new Date(i.expires_at).getTime() > Date.now());
  if (targets.length === 0) return NextResponse.json({ stored: 0, reason: "no_active_inbox" });

  // Isi email diambil SEKALI, lalu dipakai untuk semua penerima.
  let body: { html: string | null; text: string | null } = { html: null, text: null };
  let bodyFetched = false;
  try {
    body = await fetchReceivedEmailBody(event.data.email_id);
    bodyFetched = true;
  } catch (err) {
    console.error("Gagal mengambil isi email:", err);
  }

  const rows = targets.map((inbox) => ({
    inbox_id: inbox.id,
    resend_email_id: event.data.email_id,
    sender: event.data.from ?? null,
    recipient: inbox.address,
    subject: event.data.subject ?? null,
    html_body: body.html,
    text_body: body.text,
    body_fetched: bodyFetched,
  }));

  // Idempotent: retry webhook untuk inbox yang sudah menyimpan email ini diabaikan
  // oleh unique index (inbox_id, resend_email_id).
  const { data: saved, error } = await supabase
    .from("received_emails")
    .upsert(rows, { onConflict: "inbox_id,resend_email_id", ignoreDuplicates: true })
    .select("id");

  // Gagal simpan -> 500 agar Resend mengulang event.
  if (error) return NextResponse.json({ error: "Gagal menyimpan" }, { status: 500 });
  return NextResponse.json({ stored: saved?.length ?? 0, recipients: targets.length });
}
