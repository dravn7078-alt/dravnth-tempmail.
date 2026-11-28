import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

// Membaca role dari key JWT (legacy). Key tidak pernah ditampilkan atau dicatat.
function describeKey(key: string): string {
  const trimmed = key.trim();
  const hasSpace = trimmed !== key;
  if (trimmed.startsWith("sb_secret_")) return `format sb_secret (tidak didukung library ini)${hasSpace ? ", ada spasi/baris baru" : ""}`;
  if (trimmed.startsWith("sb_publishable_")) return `format sb_publishable${hasSpace ? ", ada spasi/baris baru" : ""}`;
  try {
    const payload = JSON.parse(Buffer.from(trimmed.split(".")[1] ?? "", "base64url").toString("utf8"));
    return `JWT role=${payload.role}${hasSpace ? ", ada spasi/baris baru" : ""}`;
  } catch {
    return `tidak dikenali, panjang=${trimmed.length}${hasSpace ? ", ada spasi/baris baru" : ""}`;
  }
}

// Hanya dipakai di server. Service role melewati RLS, jadi jangan pernah diimpor di komponen client.
export function getSupabase() {
  const key = env.supabaseServiceRoleKey();
  console.log("Supabase key:", describeKey(key));
  return createClient(env.supabaseUrl().trim(), key.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
