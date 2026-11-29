import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { generateToken, hashToken, randomUsername } from "@/lib/tokens";
import { isBotAuthorized } from "@/lib/api-auth";
import { ownerHash } from "@/lib/owner";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { INBOX_TTL_MINUTES, MAIL_DOMAIN, MAX_BULK_ACCOUNTS, PUBLIC_BULK_MAX } from "@/lib/constants";

export const runtime = "nodejs";

// POST /api/accounts/bulk  body: { "count": n }
// - Bot dengan Bearer TEMPMAIL_API_KEY: maksimal MAX_BULK_ACCOUNTS (default 50).
// - Website tanpa API key: maksimal PUBLIC_BULK_MAX (5), dan 3 kali per jam per IP.
export async function POST(req: Request) {
  const bot = isBotAuthorized(req);
  if (!bot) {
    const ip = clientIp(req);
    if (!(await checkRateLimit(`bulk:${ip}`, 3, 3600))) {
      return NextResponse.json({ error: "Terlalu sering. Coba lagi dalam 1 jam." }, { status: 429 });
    }
  }
  const maxAllowed = bot ? MAX_BULK_ACCOUNTS : PUBLIC_BULK_MAX;
  const owner = bot ? null : ownerHash(req);
  const ip = clientIp(req);
  const deviceInfo = (req.headers.get("user-agent") || "unknown").slice(0, 500);

  let count = 0;
  try {
    const body = await req.json();
    count = Number(body?.count);
  } catch {
    return NextResponse.json({ error: "Body harus JSON berisi count" }, { status: 400 });
  }
  if (!Number.isInteger(count) || count < 1 || count > maxAllowed) {
    return NextResponse.json({ error: `count harus 1 sampai ${maxAllowed}` }, { status: 400 });
  }

  const supabase = getSupabase();
  const expiresAt = new Date(Date.now() + INBOX_TTL_MINUTES * 60_000).toISOString();
  const { data: job } = await supabase
    .from("account_creation_jobs")
    .insert({ requested: count })
    .select("id")
    .single();

  const results: Array<Record<string, unknown>> = [];
  for (let i = 0; i < count; i++) {
    let created: Record<string, unknown> | null = null;
    // Unik dijamin oleh constraint UNIQUE di database; jika bentrok, coba username lain.
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      const username = randomUsername();
      const token = generateToken();
      const { data, error } = await supabase
        .from("temporary_inboxes")
        .insert({
          address: `${username}@${MAIL_DOMAIN}`,
          username,
          token_hash: hashToken(token),
          expires_at: expiresAt,
          source: bot ? "bot" : "bulk",
          owner_hash: owner,
          created_ip: ip,
          device_info: deviceInfo,
        })
        .select("id, address, created_at, expires_at")
        .single();
      if (!error && data) {
        created = {
          status: "created",
          id: data.id,
          address: data.address,
          token,
          createdAt: data.created_at,
          expiresAt: data.expires_at,
        };
      } else if (error?.code !== "23505") {
        created = { status: "failed", error: "Database error" };
      }
    }
    results.push(created ?? { status: "failed", error: "Tidak menemukan username unik" });
  }

  const succeeded = results.filter((r) => r.status === "created").length;
  if (job?.id) {
    await supabase
      .from("account_creation_jobs")
      .update({ succeeded, failed: count - succeeded })
      .eq("id", job.id);
  }

  return NextResponse.json(
    { requested: count, succeeded, failed: count - succeeded, results },
    { status: 201 }
  );
}
