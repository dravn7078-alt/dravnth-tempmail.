export type InboxRow = {
  id: string;
  address: string;
  username: string;
  token_hash: string;
  status: "active" | "expired" | "deleted";
  created_at: string;
  expires_at: string;
  source: "web" | "bulk" | "bot";
};

export type EmailRow = {
  id: string;
  inbox_id: string;
  resend_email_id: string;
  sender: string | null;
  recipient: string;
  subject: string | null;
  html_body: string | null;
  text_body: string | null;
  received_at: string;
  body_fetched: boolean;
};

export type AccountResult = {
  id: string;
  address: string;
  token: string;
  createdAt: string;
  expiresAt: string;
};
