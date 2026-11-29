import { getSupabase } from "./supabase";

// Rate limiter atomik di PostgreSQL.
// Jika database gagal, request ditolak (fail closed).
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  try {
    const { data, error } = await getSupabase().rpc(
      "check_rate_limit",
      {
        p_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      }
    );

    if (error) {
      console.error("[RATE_LIMIT] Database operation failed:", error.message);
      return false;
    }

    return data === true;
  } catch (error) {
    console.error("[RATE_LIMIT] Operation failed:", error);
    return false;
  }
}

// Menggunakan IP yang diteruskan oleh Netlify.
export function clientIp(req: Request): string {
  return req.headers.get("x-nf-client-connection-ip") || "unknown";
}
