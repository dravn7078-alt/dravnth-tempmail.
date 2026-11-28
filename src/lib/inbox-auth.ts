import { getSupabase } from "./supabase";
import { tokensMatch } from "./tokens";
import { isBotAuthorized } from "./api-auth";

// Akses inbox: token inbox (Bearer) atau API key bot.
// ID salah, token salah, atau inbox kedaluwarsa semuanya menghasilkan 404 yang sama.
export async function authorizeInbox(req: Request, id: string) {
  const { data: inbox } = await getSupabase()
    .from("temporary_inboxes")
    .select("id, address, token_hash, status, expires_at")
    .eq("id", id)
    .maybeSingle();

  const notFound = { ok: false as const, status: 404, error: "Inbox tidak ditemukan" };
  if (!inbox) return notFound;
  if (inbox.status !== "active" || new Date(inbox.expires_at).getTime() <= Date.now()) return notFound;

  if (isBotAuthorized(req)) return { ok: true as const, inbox };

  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !tokensMatch(token, inbox.token_hash)) return notFound;

  return { ok: true as const, inbox };
}
