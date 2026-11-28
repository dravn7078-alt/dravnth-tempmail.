
import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

// Hanya digunakan di server.
// Jangan pernah import file ini ke komponen client.

export function getSupabase() {
  const url = env.supabaseUrl();
  const key = env.supabaseServiceRoleKey();

  // Pemeriksaan jenis key tanpa mencetak isi key.
  let keyRole = "unknown";

  if (key.startsWith("sb_secret_")) {
    keyRole = "secret_key";
  } else if (key.startsWith("sb_publishable_")) {
    keyRole = "publishable_key";
  } else {
    try {
      const payload = JSON.parse(
        Buffer.from(
          key.split(".")[1],
          "base64url"
        ).toString("utf8")
      );

      keyRole = payload.role || "unknown";
    } catch {
      keyRole = "invalid_or_unknown";
    }
  }

  console.info("[DRAVNTH SUPABASE CHECK]", {
    host: new URL(url).host,
    keyRole,
    keyLength: key.length,
  });

  if (
    keyRole === "publishable_key" ||
    keyRole === "invalid_or_unknown"
  ) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY bukan Secret API Key atau service_role JWT yang valid"
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
