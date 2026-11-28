import type { Config } from "@netlify/functions";
import { getSupabase } from "../../src/lib/supabase";

// Scheduled Function: dijalankan Netlify setiap 15 menit pada published deploy.
// Tidak ada endpoint HTTP publik, sehingga tidak perlu secret.
export const config: Config = {
  schedule: "*/15 * * * *",
};

export default async function handler() {
  const supabase = getSupabase();
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("temporary_inboxes")
    .delete()
    .lt("expires_at", now)
    .select("id");

  if (error) {
    console.error("Cleanup inbox gagal:", error.message);
    return;
  }

  const oneDayAgo = new Date(Date.now() - 86_400_000).toISOString();
  await supabase.from("rate_limits").delete().lt("window_start", oneDayAgo);

  console.log(`Cleanup selesai: ${data?.length ?? 0} inbox dihapus`);
}
