import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

// Server only. Jangan import ke komponen client.
export function getSupabase() {
  const url = env.supabaseUrl().trim();
  const key = env.supabaseServiceRoleKey().trim();

  let keyType = "invalid";

  if (/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(key)) {
    keyType = "secret_api_key";
  } else if (key.startsWith("sb_publishable_")) {
    throw new Error(
      "Supabase publishable key tidak boleh digunakan di server"
    );
  } else {
    try {
      const parts = key.split(".");
      if (parts.length !== 3) throw new Error("Invalid JWT");

      const payload = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8")
      );

      if (payload.role !== "service_role") {
        throw new Error("JWT bukan service_role");
      }

      keyType = "service_role_jwt";
    } catch {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY harus berupa Secret API Key atau service_role JWT yang valid"
      );
    }
  }

  console.info("[DRAVNTH SUPABASE CHECK]", {
    host: new URL(url).host,
    keyType,
  });

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
