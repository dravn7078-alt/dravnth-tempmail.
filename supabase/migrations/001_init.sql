create extension if not exists "pgcrypto";

create table if not exists temporary_inboxes (
  id uuid primary key default gen_random_uuid(),
  address text not null unique,
  username text not null unique,
  token_hash text not null,
  status text not null default 'active' check (status in ('active','expired','deleted')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  source text not null default 'web' check (source in ('web','bulk','bot'))
);
create index if not exists idx_inboxes_expires on temporary_inboxes (expires_at);
create index if not exists idx_inboxes_token on temporary_inboxes (token_hash);

create table if not exists received_emails (
  id uuid primary key default gen_random_uuid(),
  inbox_id uuid not null references temporary_inboxes(id) on delete cascade,
  resend_email_id text not null,
  sender text,
  recipient text not null,
  subject text,
  html_body text,
  text_body text,
  received_at timestamptz not null default now(),
  body_fetched boolean not null default false
);
create index if not exists idx_emails_inbox on received_emails (inbox_id, received_at desc);

-- Idempotency key: satu email Resend boleh masuk ke banyak inbox (satu per penerima),
-- tetapi satu inbox tidak boleh menyimpan email yang sama dua kali (webhook retry).
create unique index if not exists uq_emails_inbox_resend
  on received_emails (inbox_id, resend_email_id);

create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked boolean not null default false
);

create table if not exists account_creation_jobs (
  id uuid primary key default gen_random_uuid(),
  requested integer not null,
  succeeded integer not null default 0,
  failed integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists rate_limits (
  key text primary key,
  count integer not null default 0,
  window_start timestamptz not null default now()
);

alter table temporary_inboxes enable row level security;
alter table received_emails enable row level security;
alter table api_keys enable row level security;
alter table account_creation_jobs enable row level security;
alter table rate_limits enable row level security;
