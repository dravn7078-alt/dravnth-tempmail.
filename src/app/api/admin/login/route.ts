
import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import {
  makeAdminSession,
  adminCookieName,
  isAdminRequest,
} from "@/lib/admin-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

function equal(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);

  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: Request) {
  if (
    !(await checkRateLimit(
      `admin-login:${clientIp(req)}`,
      8,
      900
    ))
  ) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Coba lagi 15 menit." },
      { status: 429 }
    );
  }

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan tidak valid" },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Format login tidak valid" },
      { status: 400 }
    );
  }

  const input = body as {
    username?: unknown;
    password?: unknown;
  };

  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;

  // Tidak pernah mencetak isi credential ke log.
  if (!username || !password || !sessionSecret || sessionSecret.length < 32) {
    console.error("[DRAVNTH ADMIN CONFIG]", {
      usernameConfigured: Boolean(username),
      passwordConfigured: Boolean(password),
      sessionSecretConfigured: Boolean(sessionSecret),
      sessionSecretLengthValid: Boolean(sessionSecret && sessionSecret.length >= 32),
    });

    return NextResponse.json(
      { error: "Konfigurasi admin belum lengkap. Periksa Environment Variables Netlify." },
      { status: 500 }
    );
  }

  const inputUsername =
    typeof input.username === "string" ? input.username.trim() : "";

  const inputPassword =
    typeof input.password === "string" ? input.password : "";

  const usernameMatch = equal(inputUsername, username.trim());
  const passwordMatch = equal(inputPassword, password);

  if (!usernameMatch || !passwordMatch) {
    console.warn("[DRAVNTH ADMIN LOGIN]", {
      usernameMatch,
      passwordMatch,
    });

    return NextResponse.json(
      { error: "Username atau password salah" },
      { status: 401 }
    );
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );

  response.cookies.set(adminCookieName, makeAdminSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 8 * 60 * 60,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );

  response.cookies.set(adminCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });

  return response;
}

export async function GET(req: Request) {
  const authenticated = isAdminRequest(req);

  return NextResponse.json(
    { authenticated },
    {
      status: authenticated ? 200 : 401,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}
