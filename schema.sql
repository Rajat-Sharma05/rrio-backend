-- ─────────────────────────────────────────────────────────────────
-- ChatApp — Supabase Schema
-- Run this in: Supabase Dashboard → SQL Editor → New query → Run
-- ─────────────────────────────────────────────────────────────────

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ── Users (public profile, mirrors auth.users) ────────────────────
create table if not exists public.users (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null,
  email       text not null unique,
  phone       text,
  about       text not null default 'Hey there! I am using ChatApp',
  avatar_url  text,
  created_at  timestamptz not null default now()
);

-- ── Conversations ─────────────────────────────────────────────────
create table if not exists public.conversations (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  is_group            boolean not null default false,
  group_description   text,
  created_by          uuid references public.users(id),
  last_activity       timestamptz not null default now(),
  created_at          timestamptz not null default now()
);

-- ── Participants ──────────────────────────────────────────────────
create table if not exists public.conversation_participants (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id         uuid references public.users(id) on delete cascade,
  is_pinned       boolean not null default false,
  unread_count    integer not null default 0,
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- ── Messages ──────────────────────────────────────────────────────
create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.users(id),
  text            text not null,
  type            text not null default 'text' check (type in ('text','image','voice','system')),
  status          text not null default 'sent' check (status in ('sent','delivered','read')),
  is_deleted      boolean not null default false,
  created_at      timestamptz not null default now()
);

-- Fast lookup: messages by conversation ordered by time
create index if not exists idx_messages_conv_time
  on public.messages(conversation_id, created_at desc);

-- Fast lookup: participants per conversation
create index if not exists idx_participants_conv
  on public.conversation_participants(conversation_id);

-- ── Helper: increment unread for everyone except sender ───────────
create or replace function public.increment_unread(
  p_conversation_id uuid,
  p_sender_id       uuid
)
returns void language plpgsql security definer as $$
begin
  update public.conversation_participants
  set unread_count = unread_count + 1
  where conversation_id = p_conversation_id
    and user_id <> p_sender_id;
end;
$$;

-- ── Row-Level Security ────────────────────────────────────────────
alter table public.users                    enable row level security;
alter table public.conversations            enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                 enable row level security;

-- users: anyone can read profiles; only the owner can update theirs
drop policy if exists "users_select" on public.users;
drop policy if exists "users_update" on public.users;
create policy "users_select" on public.users for select using (true);
create policy "users_update" on public.users for update using (auth.uid() = id);

-- conversations: visible only if you are a participant
drop policy if exists "conversations_select" on public.conversations;
create policy "conversations_select" on public.conversations for select
  using (
    exists (
      select 1 from public.conversation_participants
      where conversation_id = id and user_id = auth.uid()
    )
  );

-- participants: visible only if you are in the same conversation
drop policy if exists "participants_select" on public.conversation_participants;
create policy "participants_select" on public.conversation_participants for select
  using (
    exists (
      select 1 from public.conversation_participants cp2
      where cp2.conversation_id = conversation_id and cp2.user_id = auth.uid()
    )
  );

-- messages: visible only if you are a participant
drop policy if exists "messages_select" on public.messages;
create policy "messages_select" on public.messages for select
  using (
    exists (
      select 1 from public.conversation_participants
      where conversation_id = messages.conversation_id and user_id = auth.uid()
    )
  );
