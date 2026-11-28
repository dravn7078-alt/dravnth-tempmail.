import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { generateToken, hashToken, randomUsername } from "@/lib/tokens";
import { customSchema, errorMessage } from "@/lib/validation";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { isBotAuthorized } from "@/lib/api-auth";
import { INBOX_TTL_MINUTES, MAIL_DOMAIN } from "@/lib/constants";

export const runtime = "nodejs";

// POST /api/accounts  body: { "username"?: string }  (kosong = random)
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await checkRateLimit(`create:${ip}`, 20, 3600))) {
    return NextResponse.json({ error: "Terlalu banyak permintaan, coba lagi nanti" }, { status: 429 });
  }

  let body: { username?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const isCustom = typeof body.username === "string" && body.username.trim() !== "";
  let username: string;
  try {
    username = isCustom ? customSchema.parse({ username: body.username }).username : randomUsername();
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 400 });
  }

  const supabase = getSupabase();
  const token = generateToken();
  const expiresAt = new Date(Date.now() + INBOX_TTL_MINUTES * 60_000).toISOString();
  const address = `${username}@${MAIL_DOMAIN}`;

  // Coba beberapa kali untuk random; untuk custom langsung gagal jika sudah dipakai.
  const attempts = isCustom ? 1 : 5;
  for (let i = 0; i < attempts; i++) {
    const candidate = isCustom ? username : i === 0 ? username : randomUsername();
    const { data, error } = await supabase
      .from("temporary_inboxes")
      .insert({
        address: `${candidate}@${MAIL_DOMAIN}`,
        username: candidate,
        token_hash: hashToken(token),
        expires_at: expiresAt,
        source: "web",
      })
      .select("id, address, created_at, expires_at")
      .single();

    if (!error && data) {
      return NextResponse.json(
        { id: data.id, address: data.address, token, createdAt: data.created_at, expiresAt: data.expires_at },
        { status: 201 }
      );
    }
    if (error?.code !== "23505") {
      // Catat penyebab asli ke log Netlify (Functions > logs) agar mudah dilacak.
      console.error("Insert inbox gagal:", { code: error?.code, message: error?.message, details: error?.details, hint: error?.hint });
      return NextResponse.json({ error: "Gagal membuat inbox" }, { status: 500 });
    }
    if (isCustom) {
      return NextResponse.json({ error: "Username sudah digunakan, pilih yang lain" }, { status: 409 });
    }
  }
  return NextResponse.json({ error: "Gagal menemukan username unik, coba lagi" }, { status: 503 });
}

// GET /api/accounts  (khusus bot, Bearer TEMPMAIL_API_KEY) -> daftar inbox aktif
export async function GET(req: Request) {
  if (!isBotAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await getSupabase()
    .from("temporary_inboxes")
    .select("id, address, status, created_at, expires_at, source")
    .eq("status", "active")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return NextResponse.json({ error: "Gagal mengambil data" }, { status: 500 });
  return NextResponse.json({ accounts: data });
}
