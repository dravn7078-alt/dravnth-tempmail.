import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const headers = {
  "Cache-Control": "no-store, private, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export async function GET(
  req: Request,
  { params }: { params: { address: string } }
) {
  const address = (params.address || "").trim().toLowerCase();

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
    `public-inbox:${clientIp(req)}`,
    60,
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

    const { data: inbox, error } = await supabase
      .from("temporary_inboxes")
      .select("id,address,status,expires_at")
      .eq("address", address)
      .maybeSingle();

    if (error) {
      console.error("[PUBLIC_INBOX] Lookup failed:", error.message);
      return NextResponse.json(
        { error: "Gagal mengambil inbox" },
        { status: 500, headers }
      );
    }

    const expiry = inbox ? new Date(inbox.expires_at).getTime() : 0;

    if (
      !inbox ||
      inbox.status !== "active" ||
      !Number.isFinite(expiry) ||
      expiry <= Date.now()
    ) {
      return NextResponse.json(
        { error: "Inbox tidak ditemukan atau sudah kedaluwarsa" },
        { status: 404, headers }
      );
    }

    const { data: emails, error: mailError } = await supabase
      .from("received_emails")
      .select("id,sender,subject,received_at")
      .eq("inbox_id", inbox.id)
      .order("received_at", { ascending: false })
      .limit(100);

    if (mailError) {
      console.error("[PUBLIC_INBOX] Email lookup failed:", mailError.message);
      return NextResponse.json(
        { error: "Gagal mengambil pesan" },
        { status: 500, headers }
      );
    }

    return NextResponse.json(
      {
        address: inbox.address,
        expiresAt: inbox.expires_at,
        emails: emails || [],
      },
      { headers }
    );
  } catch (error) {
    console.error("[PUBLIC_INBOX] Request failed:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server" },
      { status: 500, headers }
    );
  }
}
