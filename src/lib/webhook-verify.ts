import { Webhook } from "svix";
import { env } from "./env";

export function verifyResendWebhook(rawBody: string, headers: Headers): unknown {
  const wh = new Webhook(env.resendWebhookSecret());
  return wh.verify(rawBody, {
    "svix-id": headers.get("svix-id") || "",
    "svix-timestamp": headers.get("svix-timestamp") || "",
    "svix-signature": headers.get("svix-signature") || "",
  });
}
