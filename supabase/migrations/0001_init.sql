-- Multi-LLM Comparison Chat App — initial schema
-- Run this in the Supabase SQL editor, or via `supabase db push` if using the CLI.

create extension if not exists "pgcrypto";

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'New conversation',
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  model text, -- null for user messages; OpenRouter model id for assistant messages
  content text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_id on messages (conversation_id);
create index if not exists idx_messages_created_at on messages (created_at);

create table if not exists message_metrics (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages (id) on delete cascade,
  model text not null,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(12, 8),
  latency_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_message_metrics_message_id on message_metrics (message_id);

create table if not exists logs (
  id uuid primary key default gen_random_uuid(),
  level text not null default 'info' check (level in ('debug', 'info', 'warn', 'error')),
  event text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_logs_created_at on logs (created_at);

-- This app uses a custom PIN gate (not Supabase Auth) and talks to Supabase
-- exclusively from server-side route handlers using the service role key,
-- so Row Level Security can stay disabled. If you later expose these tables
-- to the browser with the anon key, enable RLS and add matching policies.
