import { createHmac, timingSafeEqual } from "crypto";

const COOKIE = "dravnth_admin_session";
const SESSION_DURATION = 8 * 60 * 60 * 1000;

function secret() {
  const value = process.env.ADMIN_SESSION_SECRET;

  if (!value || value.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET harus minimal 32 karakter");
  }

  return value;
}

export function makeAdminSession() {
  const expires = String(Date.now() + SESSION_DURATION);
  const signature = createHmac("sha256", secret())
    .update(expires)
    .digest("hex");

  return `${expires}.${signature}`;
}

export function isAdminRequest(req: Request) {
  try {
    const cookieHeader = req.headers.get("cookie") || "";

    const cookie = cookieHeader
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE}=`));

    if (!cookie) return false;

    const raw = cookie.slice(COOKIE.length + 1);
    const parts = raw.split(".");

    if (parts.length !== 2) return false;

    const [expires, signature] = parts;

    if (!/^\d{13}$/.test(expires)) return false;
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

    const expiryTime = Number(expires);
    const now = Date.now();

    if (!Number.isSafeInteger(expiryTime)) return false;
    if (expiryTime <= now) return false;
    if (expiryTime > now + SESSION_DURATION) return false;

    const expected = createHmac("sha256", secret())
      .update(expires)
      .digest("hex");

    const actualBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expected, "hex");

    return (
      actualBuffer.length === expectedBuffer.length &&
      timingSafeEqual(actualBuffer, expectedBuffer)
    );
  } catch {
    return false;
  }
}

export const adminCookieName = COOKIE;
