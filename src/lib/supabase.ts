import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

// Hanya dipakai di server. Service role melewati RLS, jadi jangan pernah diimpor di komponen client.
export function getSupabase() {
  return createClient(env.supabaseUrl(), env.supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
