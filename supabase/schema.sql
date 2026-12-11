create table if not exists public.chat_people (
  room text not null,
  id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 24),
  color smallint not null check (color between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (room, id)
);

create unique index if not exists chat_people_room_name
  on public.chat_people (room, lower(name));

create table if not exists public.chat_messages (
  room text not null,
  id uuid not null,
  person_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key (room, id),
  foreign key (room, person_id) references public.chat_people (room, id)
);

create index if not exists chat_messages_room_recent
  on public.chat_messages (room, created_at desc, id desc);

alter table public.chat_people enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_people, public.chat_messages from anon, authenticated;
grant select, insert on public.chat_people, public.chat_messages to service_role;

-- Existing rooms keep their invite links and message history.
create table if not exists public.chat_rooms (
  room text primary key,
  title text not null check (char_length(btrim(title)) between 1 and 60)
);

-- Only rooms created for the shared lobby have a public ID.
alter table public.chat_rooms
  add column if not exists public_id uuid,
  add column if not exists owner_key_hash text,
  add column if not exists guest_labels_public boolean not null default false,
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists chat_rooms_public_id
  on public.chat_rooms (public_id) where public_id is not null;

alter table public.chat_rooms enable row level security;
revoke all on public.chat_rooms from anon, authenticated;
grant select, insert, delete on public.chat_rooms to service_role;
grant update (guest_labels_public) on public.chat_rooms to service_role;

-- Backfill legacy rooms once and delete their messages with the room.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.chat_messages'::regclass
      and conname = 'chat_messages_room_fkey'
  ) then
    insert into public.chat_rooms (room, title)
    select room, '친구들의 대화방' from public.chat_people
    union
    select room, '친구들의 대화방' from public.chat_messages
    on conflict (room) do nothing;

    alter table public.chat_messages
      add constraint chat_messages_room_fkey
      foreign key (room) references public.chat_rooms (room) on delete cascade;
  end if;
end $$;

-- New messages store the hardcoded sender's name and color at the time of sending.
-- The existing foreign key still resolves the authors of older messages.
alter table public.chat_messages
  add column if not exists sender_name text check (char_length(btrim(sender_name)) between 1 and 24),
  add column if not exists sender_color smallint check (sender_color between 0 and 5),
  add column if not exists guest_key text,
  add column if not exists guest_nickname text,
  alter column person_id drop not null;
