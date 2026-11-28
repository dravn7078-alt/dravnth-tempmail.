import { getSupabase } from "./supabase";

// Counter fixed-window di Supabase, konsisten antar instance serverless.
export async function checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const supabase = getSupabase();
  const now = new Date();
  const { data } = await supabase.from("rate_limits").select("*").eq("key", key).maybeSingle();

  const expired = !data || now.getTime() - new Date(data.window_start).getTime() > windowSeconds * 1000;
  const nextCount = expired ? 1 : data.count + 1;
  const windowStart = expired ? now.toISOString() : data.window_start;

  await supabase.from("rate_limits").upsert({ key, count: nextCount, window_start: windowStart });
  return nextCount <= limit;
}

// Netlify menulis IP asli klien di x-nf-client-connection-ip. Header ini diset oleh
// edge Netlify sendiri, sehingga klien tidak bisa memalsukannya lewat request.
// x-forwarded-for TIDAK dipakai karena bisa diisi sembarang oleh klien.
export function clientIp(req: Request): string {
  return req.headers.get("x-nf-client-connection-ip") || "unknown";
}
