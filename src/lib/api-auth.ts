import { timingSafeEqual } from "crypto";
import { env } from "./env";

// Autentikasi bot: Authorization: Bearer <TEMPMAIL_API_KEY>
export function isBotAuthorized(req: Request): boolean {
  let expected: string;
  try {
    expected = env.tempmailApiKey();
  } catch {
    return false;
  }
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
