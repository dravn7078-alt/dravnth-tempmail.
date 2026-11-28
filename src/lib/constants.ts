export const MAIL_DOMAIN = process.env.MAIL_DOMAIN || "dravnth.my.id";
export const INBOX_TTL_MINUTES = Number(process.env.INBOX_TTL_MINUTES || 60);
export const MAX_BULK_ACCOUNTS = Number(process.env.MAX_BULK_ACCOUNTS || 50);
export const PUBLIC_BULK_MAX = 5;

export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "root", "postmaster", "abuse", "webmaster",
  "hostmaster", "support", "noreply", "no-reply", "security", "system",
  "mailer-daemon", "help", "info", "api", "www",
]);
