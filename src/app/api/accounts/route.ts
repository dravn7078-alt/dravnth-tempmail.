
import { NextResponse } from "next/server";

import { getSupabase } from "@/lib/supabase";
import {
  generateToken,
  hashToken,
  randomUsername,
} from "@/lib/tokens";

import {
  customSchema,
  errorMessage,
} from "@/lib/validation";

import {
  checkRateLimit,
  clientIp,
} from "@/lib/rate-limit";

import { isBotAuthorized } from "@/lib/api-auth";
import { ownerHash } from "@/lib/owner";

import {
  INBOX_TTL_MINUTES,
  MAIL_DOMAIN,
} from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/accounts
// Body kosong = email random
// Body { "username": "customname" } = email custom

export async function POST(req: Request) {
  try {
    // 1. Rate limit
    const ip = clientIp(req);
    const owner = ownerHash(req);
    const deviceInfo = (req.headers.get("user-agent") || "unknown").slice(0, 500);

    const allowed = await checkRateLimit(
      `create:${ip}`,
      20,
      3600
    );

    if (!allowed) {
      return NextResponse.json(
        {
          error: "Terlalu banyak permintaan, coba lagi nanti",
        },
        { status: 429 }
      );
    }

    // 2. Baca request
    let body: { username?: string } = {};

    try {
      body = await req.json();
    } catch {
      body = {};
    }

    // 3. Validasi username
    const isCustom =
      typeof body.username === "string" &&
      body.username.trim() !== "";

    let username: string;

    try {
      username = isCustom
        ? customSchema.parse({
            username: body.username,
          }).username
        : randomUsername();
    } catch (err) {
      return NextResponse.json(
        { error: errorMessage(err) },
        { status: 400 }
      );
    }

    // 4. Supabase server client
    const supabase = getSupabase();

    // 5. Generate token dan expiry
    const token = generateToken();

    const expiresAt = new Date(
      Date.now() + INBOX_TTL_MINUTES * 60_000
    ).toISOString();

    // 6. Percobaan membuat inbox
    const attempts = isCustom ? 1 : 5;

    console.info("[DRAVNTH CREATE INBOX]", {
      type: isCustom ? "custom" : "random",
      domain: MAIL_DOMAIN,
    });

    for (let i = 0; i < attempts; i++) {
      const candidate = isCustom
        ? username
        : i === 0
          ? username
          : randomUsername();

      const address = `${candidate}@${MAIL_DOMAIN}`;

      const { data, error } = await supabase
        .from("temporary_inboxes")
        .insert({
          address,
          username: candidate,
          token_hash: hashToken(token),
          expires_at: expiresAt,
          source: "web",
          owner_hash: owner,
          created_ip: ip,
          device_info: deviceInfo,
        })
        .select("id, address, created_at, expires_at")
        .single();

      // 7. Inbox berhasil dibuat
      if (!error && data) {
        console.info("[DRAVNTH INBOX CREATED]", {
          id: data.id,
          address: data.address,
        });

        return NextResponse.json(
          {
            id: data.id,
            address: data.address,
            token,
            createdAt: data.created_at,
            expiresAt: data.expires_at,
          },
          { status: 201 }
        );
      }

      // 8. Catat error database
      console.error("[DRAVNTH CREATE INBOX ERROR]", {
        code: error?.code,
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        attempt: i + 1,
        address,
      });

      // Username sudah digunakan
      if (error?.code === "23505") {
        if (isCustom) {
          return NextResponse.json(
            {
              error: "Username sudah digunakan, pilih yang lain",
            },
            { status: 409 }
          );
        }

        continue;
      }

      // Error database lainnya
      return NextResponse.json(
        {
          error: "Gagal membuat inbox",
          code: error?.code || "UNKNOWN",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        error: "Gagal menemukan username unik, coba lagi",
      },
      { status: 503 }
    );

  } catch (err) {
    console.error("[DRAVNTH POST FATAL ERROR]", err);

    return NextResponse.json(
      { error: "Terjadi kesalahan server" },
      { status: 500 }
    );
  }
}

// GET /api/accounts
// Khusus bot menggunakan Bearer TEMPMAIL_API_KEY

export async function GET(req: Request) {
  try {
    if (!isBotAuthorized(req)) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("temporary_inboxes")
      .select(
        "id, address, status, created_at, expires_at, source"
      )
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("[DRAVNTH GET ACCOUNTS ERROR]", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });

      return NextResponse.json(
        { error: "Gagal mengambil data" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      accounts: data || [],
    });

  } catch (err) {
    console.error("[DRAVNTH GET ACCOUNTS FATAL]", err);

    return NextResponse.json(
      { error: "Terjadi kesalahan server" },
      { status: 500 }
    );
  }
}
