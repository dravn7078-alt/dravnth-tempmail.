import { z } from "zod";
import { RESERVED_USERNAMES } from "./constants";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username minimal 3 karakter")
  .max(32, "Username maksimal 32 karakter")
  .regex(/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/, "Hanya huruf, angka, titik, strip, dan underscore; tidak boleh diawali/diakhiri simbol")
  .refine((v) => !v.includes(".."), "Tidak boleh mengandung dua titik berurutan")
  .refine((v) => !RESERVED_USERNAMES.has(v), "Alamat ini dicadangkan oleh sistem");

export const bulkSchema = z.object({
  count: z.number().int().min(1).max(50),
});

export const customSchema = z.object({
  username: usernameSchema,
});

export function errorMessage(err: unknown): string {
  if (err instanceof z.ZodError) return err.issues[0]?.message ?? "Input tidak valid";
  return err instanceof Error ? err.message : "Terjadi kesalahan";
}
