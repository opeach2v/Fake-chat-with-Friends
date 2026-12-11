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
