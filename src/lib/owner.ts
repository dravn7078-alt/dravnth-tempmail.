import { createHash } from "crypto";
export function ownerHash(req: Request): string | null {
  const key = req.headers.get("x-dravnth-owner") || "";
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(key)) return null;
  return createHash("sha256").update(key).digest("hex");
}
