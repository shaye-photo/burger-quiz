create table if not exists public.burger_quiz_teams (
  id text primary key check (id in ('ketchup', 'mayo')),
  label text not null,
  score integer not null default 0 check (score >= 0)
);

insert into public.burger_quiz_teams (id, label)
values ('ketchup', 'Team Ketchup'), ('mayo', 'Team Mayo')
on conflict (id) do nothing;

create table if not exists public.burger_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('nuggets', 'sel-ou-poivre', 'menus', 'addition', 'burger-de-la-mort')),
  prompt text not null,
  options jsonb not null,
  correct_option integer not null,
  source_label text not null,
  source_url text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.burger_quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'final', 'finished')),
  winner_team text references public.burger_quiz_teams(id),
  created_at timestamptz not null default now()
);

create table if not exists public.burger_quiz_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.burger_quiz_sessions(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  team_id text not null references public.burger_quiz_teams(id),
  created_at timestamptz not null default now(),
  unique (session_id, display_name)
);

create table if not exists public.burger_quiz_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.burger_quiz_sessions(id) on delete cascade,
  question_id uuid not null references public.burger_quiz_questions(id),
  participant_id uuid not null references public.burger_quiz_participants(id) on delete cascade,
  team_id text not null references public.burger_quiz_teams(id),
  selected_option integer,
  is_correct boolean not null,
  miams_awarded integer not null default 0 check (miams_awarded >= 0),
  created_at timestamptz not null default now(),
  unique (session_id, question_id, participant_id)
);

create index if not exists burger_quiz_participants_session_idx
  on public.burger_quiz_participants (session_id);
create index if not exists burger_quiz_answers_session_idx
  on public.burger_quiz_answers (session_id);

alter table public.burger_quiz_teams enable row level security;
alter table public.burger_quiz_questions enable row level security;
alter table public.burger_quiz_sessions enable row level security;
alter table public.burger_quiz_participants enable row level security;
alter table public.burger_quiz_answers enable row level security;

drop policy if exists "Burger quiz teams are viewable by everyone" on public.burger_quiz_teams;
create policy "Burger quiz teams are viewable by everyone"
  on public.burger_quiz_teams for select using (true);

drop policy if exists "Burger quiz questions are viewable by everyone" on public.burger_quiz_questions;
create policy "Burger quiz questions are viewable by everyone"
  on public.burger_quiz_questions for select using (true);
