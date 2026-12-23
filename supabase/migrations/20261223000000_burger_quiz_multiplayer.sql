alter table public.burger_quiz_sessions
  add column if not exists code text,
  add column if not exists host_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists scores jsonb not null default '{"ketchup":0,"mayo":0}'::jsonb,
  add column if not exists current_game text,
  add column if not exists current_question_id uuid references public.burger_quiz_questions(id),
  add column if not exists question_position integer not null default 0,
  add column if not exists final_candidate_id uuid references public.burger_quiz_participants(id),
  add column if not exists final_results jsonb,
  add column if not exists updated_at timestamptz not null default now();

alter table public.burger_quiz_participants
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

create unique index if not exists burger_quiz_sessions_code_idx
  on public.burger_quiz_sessions (code) where code is not null;
create unique index if not exists burger_quiz_participants_session_user_idx
  on public.burger_quiz_participants (session_id, user_id) where user_id is not null;
create index if not exists burger_quiz_answers_session_question_idx
  on public.burger_quiz_answers (session_id, question_id);

create table if not exists public.burger_quiz_action_locks (
  session_id uuid primary key references public.burger_quiz_sessions(id) on delete cascade,
  token uuid,
  locked_until timestamptz not null default now()
);

create table if not exists public.burger_quiz_security_counters (
  subject text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);

create or replace function public.burger_quiz_is_session_member(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.burger_quiz_participants
    where session_id = target_session_id and user_id = auth.uid()
  );
$$;

create or replace function public.burger_quiz_acquire_lock(target_session_id uuid, lock_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  acquired boolean;
begin
  insert into public.burger_quiz_action_locks as current_lock (session_id, token, locked_until)
  values (target_session_id, lock_token, now() + interval '30 seconds')
  on conflict (session_id) do update
    set token = excluded.token, locked_until = excluded.locked_until
    where current_lock.locked_until <= now()
  returning true into acquired;
  return coalesce(acquired, false);
end;
$$;

create or replace function public.burger_quiz_release_lock(target_session_id uuid, lock_token uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.burger_quiz_action_locks
  set token = null, locked_until = now()
  where session_id = target_session_id and token = lock_token;
$$;

create or replace function public.burger_quiz_consume_rate_limit(
  subject_key text,
  max_count integer,
  window_interval interval
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_window_start timestamptz;
  v_count integer;
begin
  insert into public.burger_quiz_security_counters as existing (subject, window_start, count)
  values (subject_key, now(), 1)
  on conflict (subject) do update
    set window_start = case
      when existing.window_start + window_interval <= now() then now()
      else existing.window_start
    end,
    count = case
      when existing.window_start + window_interval <= now() then 1
      else existing.count + 1
    end
  returning window_start, count into v_window_start, v_count;
  return v_count <= max_count;
end;
$$;

create or replace view public.burger_quiz_questions_public as
select id, category, prompt, options, source_label, source_url, created_at
from public.burger_quiz_questions
where active;

drop policy if exists "Burger quiz questions are viewable by everyone" on public.burger_quiz_questions;
revoke all on public.burger_quiz_questions from anon, authenticated;
revoke insert, update, delete on public.burger_quiz_teams, public.burger_quiz_questions from anon, authenticated;
grant select on public.burger_quiz_questions_public to anon, authenticated;

alter table public.burger_quiz_sessions enable row level security;
alter table public.burger_quiz_participants enable row level security;
alter table public.burger_quiz_answers enable row level security;
alter table public.burger_quiz_action_locks enable row level security;
alter table public.burger_quiz_security_counters enable row level security;

revoke all on public.burger_quiz_sessions, public.burger_quiz_participants, public.burger_quiz_answers,
  public.burger_quiz_action_locks, public.burger_quiz_security_counters from anon, authenticated;
grant select on public.burger_quiz_sessions, public.burger_quiz_participants to authenticated;
grant all on public.burger_quiz_sessions, public.burger_quiz_participants, public.burger_quiz_answers,
  public.burger_quiz_action_locks, public.burger_quiz_security_counters to service_role;

drop policy if exists "Burger quiz sessions are viewable by members" on public.burger_quiz_sessions;
create policy "Burger quiz sessions are viewable by members"
  on public.burger_quiz_sessions for select to authenticated
  using (public.burger_quiz_is_session_member(id));

drop policy if exists "Burger quiz participants are viewable by members" on public.burger_quiz_participants;
create policy "Burger quiz participants are viewable by members"
  on public.burger_quiz_participants for select to authenticated
  using (public.burger_quiz_is_session_member(session_id));

revoke all on function public.burger_quiz_is_session_member(uuid) from public;
grant execute on function public.burger_quiz_is_session_member(uuid) to authenticated;
revoke all on function public.burger_quiz_acquire_lock(uuid, uuid) from public, anon, authenticated;
revoke all on function public.burger_quiz_release_lock(uuid, uuid) from public, anon, authenticated;
revoke all on function public.burger_quiz_consume_rate_limit(text, integer, interval) from public, anon, authenticated;
grant execute on function public.burger_quiz_acquire_lock(uuid, uuid) to service_role;
grant execute on function public.burger_quiz_release_lock(uuid, uuid) to service_role;
grant execute on function public.burger_quiz_consume_rate_limit(text, integer, interval) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'burger_quiz_sessions'
  ) then
    alter publication supabase_realtime add table public.burger_quiz_sessions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'burger_quiz_participants'
  ) then
    alter publication supabase_realtime add table public.burger_quiz_participants;
  end if;
end
$$;
