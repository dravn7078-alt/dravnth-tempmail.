import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { sanitizeEmailHtml } from "@/lib/sanitize";
import { fetchReceivedEmailBody } from "@/lib/resend";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const headers = {
  "Cache-Control": "no-store, private, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const id = params.id || "";
  const address = (
    new URL(req.url).searchParams.get("address") || ""
  ).trim().toLowerCase();

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(id)) {
    return NextResponse.json(
      { error: "Pesan tidak ditemukan" },
      { status: 404, headers }
    );
  }

  if (
    address.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
  ) {
    return NextResponse.json(
      { error: "Alamat inbox tidak valid" },
      { status: 400, headers }
    );
  }

  const allowed = await checkRateLimit(
    `public-message:${clientIp(req)}`,
    30,
    60
  );

  if (!allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429, headers }
    );
  }

  try {
    const supabase = getSupabase();

    const { data: email, error: emailError } = await supabase
      .from("received_emails")
      .select(
        "id,inbox_id,resend_email_id,sender,subject,received_at,html_body,text_body,body_fetched"
      )
      .eq("id", id)
      .maybeSingle();

    if (emailError) {
      console.error("[PUBLIC_MESSAGE] Lookup failed:", emailError.message);
      return NextResponse.json(
        { error: "Gagal mengambil pesan" },
        { status: 500, headers }
      );
    }

    if (!email) {
      return NextResponse.json(
        { error: "Pesan tidak ditemukan" },
        { status: 404, headers }
      );
    }

    const { data: inbox, error: inboxError } = await supabase
      .from("temporary_inboxes")
      .select("address,status,expires_at")
      .eq("id", email.inbox_id)
      .maybeSingle();

    if (inboxError) {
      console.error("[PUBLIC_MESSAGE] Inbox lookup failed:", inboxError.message);
      return NextResponse.json(
        { error: "Gagal memeriksa inbox" },
        { status: 500, headers }
      );
    }

    const expiry = inbox ? new Date(inbox.expires_at).getTime() : 0;

    if (
      !inbox ||
      inbox.address.toLowerCase() !== address ||
      inbox.status !== "active" ||
      !Number.isFinite(expiry) ||
      expiry <= Date.now()
    ) {
      return NextResponse.json(
        { error: "Pesan tidak ditemukan atau inbox sudah kedaluwarsa" },
        { status: 404, headers }
      );
    }

    let current = email;

    if (!current.body_fetched) {
      try {
        const body = await fetchReceivedEmailBody(current.resend_email_id);

        const { data: updated, error: updateError } = await supabase
          .from("received_emails")
          .update({
            html_body: body.html,
            text_body: body.text,
            body_fetched: true,
          })
          .eq("id", current.id)
          .eq("inbox_id", email.inbox_id)
          .select(
            "id,inbox_id,resend_email_id,sender,subject,received_at,html_body,text_body,body_fetched"
          )
          .single();

        if (!updateError && updated) {
          current = updated;
        }
      } catch (error) {
        console.error("[PUBLIC_MESSAGE] Body fetch failed:", error);
      }
    }

    return NextResponse.json(
      {
        id: current.id,
        sender: current.sender,
        subject: current.subject,
        receivedAt: current.received_at,
        html: sanitizeEmailHtml(current.html_body),
        text: current.text_body || "",
      },
      { headers }
    );
  } catch (error) {
    console.error("[PUBLIC_MESSAGE] Request failed:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server" },
      { status: 500, headers }
    );
  }
}
