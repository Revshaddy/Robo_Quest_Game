-- Robot Quest: classes, students and progress.
--
-- How to use it: in Supabase open "SQL Editor", paste this whole file and press Run.
-- It can be run again safely; it never deletes class data.
--
-- How it is protected
--   * All tables are in the schema "quest", which the web address of the project does not offer.
--   * Every table has row-level security. Teachers reach only rows of their own classes.
--   * Students have no access to any table. They call the few functions marked "students" below,
--     which check a class code, a picture secret or a sign-in token on the server.

begin;

create schema if not exists quest;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
revoke all on schema quest from public, anon;
grant usage on schema quest to authenticated;

------------------------------------------------------------------ tables

create table if not exists quest.approved_teachers (
  email text primary key check (email = lower(email))
);

create table if not exists quest.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  code text not null unique,
  age_band text not null check (age_band in ('5-7', '8-10', '11-13', '14-17')),
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  last_activity timestamptz not null default now()
);
create index if not exists classes_teacher on quest.classes (teacher_id);

create table if not exists quest.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references quest.classes (id) on delete cascade,
  nickname text not null,
  secret_hash text, -- empty after a teacher resets it
  wrong_tries int not null default 0,
  locked_until timestamptz,
  unlocked int[] not null default '{}' check (unlocked <@ array[1, 2, 3, 4, 5, 6, 7, 8]),
  joined_at timestamptz not null default now(),
  last_activity timestamptz not null default now(),
  unique (class_id, nickname)
);

create table if not exists quest.student_sessions (
  token_hash text primary key,
  student_id uuid not null references quest.students (id) on delete cascade,
  last_used timestamptz not null default now()
);
create index if not exists sessions_student on quest.student_sessions (student_id);

create table if not exists quest.progress (
  student_id uuid not null references quest.students (id) on delete cascade,
  mission_id text not null check (mission_id ~ '^(w[1-8]-m[1-6]|w[1-8]-free|free-[1-8])$'),
  goal boolean not null default false,
  blocks boolean not null default false,
  bonus boolean not null default false,
  attempts int not null default 0,
  fail_streak int not null default 0,
  work jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (student_id, mission_id)
);

-- Wrong class codes and nicknames, to slow down guessing. "who" is a scrambled network address
-- that cannot be read back. Rows are removed after a day.
create table if not exists quest.wrong_guesses (
  who text not null,
  at timestamptz not null default now()
);
create index if not exists wrong_guesses_who on quest.wrong_guesses (who, at);

create table if not exists quest.scramble (
  only_one boolean primary key default true check (only_one),
  key text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into quest.scramble default values on conflict do nothing;

------------------------------------------------------------------ helpers (nobody calls these directly)

create or replace function quest.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join quest.approved_teachers a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

-- No vowels, so no words appear. No characters that look alike.
create or replace function quest.new_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  letters constant text := 'CDFGHJKMNPQRTVWXY34679';
  made text;
begin
  loop
    select string_agg(substr(letters, 1 + get_byte(extensions.gen_random_bytes(1), 0) % length(letters), 1), '')
      into made from generate_series(1, 6);
    exit when not exists (select 1 from quest.classes c where c.code = made);
  end loop;
  return made;
end $$;
alter table quest.classes alter column code set default quest.new_code();

create or replace function quest.who() returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(
    coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), 'unknown'), (select key from quest.scramble), 'sha256'), 'hex')
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb as h) x;
$$;

-- A whole school can share one network address, so this allows for a class full of typing mistakes.
create or replace function quest.too_many_guesses() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= 40 from quest.wrong_guesses where who = quest.who() and at > now() - interval '10 minutes';
$$;

create or replace function quest.good_secret(p int[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(array_ndims(p) = 1 and cardinality(p) = 4 and p <@ array[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] and array_position(p, null) is null, false);
$$;

create or replace function quest.sign_in(p_student uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  made text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into quest.student_sessions (token_hash, student_id) values (encode(extensions.digest(made, 'sha256'), 'hex'), p_student);
  delete from quest.student_sessions where student_id = p_student and token_hash in (
    select token_hash from quest.student_sessions where student_id = p_student order by last_used desc, token_hash offset 10);
  return made;
end $$;

-- Class data goes 12 months after the last activity.
create or replace function quest.clean_up() returns void
language sql volatile security definer set search_path = '' as $$
  delete from quest.classes where last_activity < now() - interval '12 months';
  delete from quest.student_sessions where last_used < now() - interval '6 months';
  delete from quest.wrong_guesses where at < now() - interval '1 day';
$$;

------------------------------------------------------------------ row-level security

alter table quest.approved_teachers enable row level security;
alter table quest.classes enable row level security;
alter table quest.students enable row level security;
alter table quest.student_sessions enable row level security;
alter table quest.progress enable row level security;
alter table quest.wrong_guesses enable row level security;
alter table quest.scramble enable row level security;

drop policy if exists "teachers: own classes" on quest.classes;
create policy "teachers: own classes" on quest.classes for all to authenticated
  using (teacher_id = (select auth.uid()) and (select quest.is_teacher()))
  with check (teacher_id = (select auth.uid()) and (select quest.is_teacher()));

-- The inner selects obey the rules above, so these follow from owning the class.
drop policy if exists "teachers: students of own classes" on quest.students;
create policy "teachers: students of own classes" on quest.students for all to authenticated
  using (class_id in (select id from quest.classes)) with check (class_id in (select id from quest.classes));
drop policy if exists "teachers: progress in own classes" on quest.progress;
create policy "teachers: progress in own classes" on quest.progress for select to authenticated
  using (student_id in (select id from quest.students));

revoke all on all tables in schema quest from public, anon, authenticated;
grant select, delete, insert (name, age_band), update (closed) on quest.classes to authenticated;
-- The secret's hash is left out on purpose.
grant select (id, class_id, nickname, unlocked, joined_at, last_activity), delete, update (unlocked) on quest.students to authenticated;
grant select on quest.progress to authenticated;

------------------------------------------------------------------ students

create or replace function public.quest_join(p_code text, p_nickname text, p_secret int[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c quest.classes;
  s uuid;
begin
  if quest.too_many_guesses() then return '{"status":"slow_down"}'; end if;
  select * into c from quest.classes where code = upper(btrim(p_code)) for update;
  if c.id is null then
    insert into quest.wrong_guesses (who) values (quest.who());
    return '{"status":"no_class"}';
  end if;
  if c.closed then return '{"status":"closed"}'; end if;
  -- An empty nickname only asks whether the code is right.
  if p_nickname is null then return jsonb_build_object('status', 'ok', 'band', c.age_band); end if;
  if not quest.good_secret(p_secret) or p_nickname !~
    '^(Brave|Bright|Calm|Clever|Happy|Kind|Lucky|Mighty|Quick|Sunny|Super|Swift) (Dolphin|Falcon|Fox|Koala|Lion|Otter|Owl|Panda|Penguin|Rabbit|Tiger|Turtle) [1-9][0-9]$'
  then return '{"status":"bad"}'; end if;
  if (select count(*) from quest.students where class_id = c.id) >= 60 then return '{"status":"full"}'; end if;
  insert into quest.students (class_id, nickname, secret_hash)
    values (c.id, p_nickname, extensions.crypt(array_to_string(p_secret, ','), extensions.gen_salt('bf', 8)))
    on conflict (class_id, nickname) do nothing returning id into s;
  if s is null then return '{"status":"taken"}'; end if;
  update quest.classes set last_activity = now() where id = c.id;
  return jsonb_build_object('status', 'ok', 'token', quest.sign_in(s));
end $$;

create or replace function public.quest_return(p_code text, p_nickname text, p_secret int[], p_new boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c quest.classes;
  s quest.students;
  tries int;
begin
  if quest.too_many_guesses() then return '{"status":"slow_down"}'; end if;
  select * into c from quest.classes where code = upper(btrim(p_code));
  if c.id is null then
    insert into quest.wrong_guesses (who) values (quest.who());
    return '{"status":"no_class"}';
  end if;
  if c.closed then return '{"status":"closed"}'; end if;
  if not quest.good_secret(p_secret) then return '{"status":"bad"}'; end if;
  select * into s from quest.students where class_id = c.id and nickname = p_nickname for update;
  if s.id is null then
    insert into quest.wrong_guesses (who) values (quest.who());
    return '{"status":"no_match"}';
  end if;
  if s.locked_until > now() then
    return jsonb_build_object('status', 'locked', 'seconds', ceil(extract(epoch from s.locked_until - now())));
  end if;
  if s.secret_hash is null then -- the teacher reset it
    if not coalesce(p_new, false) then return '{"status":"new_secret"}'; end if;
    update quest.students set secret_hash = extensions.crypt(array_to_string(p_secret, ','), extensions.gen_salt('bf', 8)) where id = s.id;
  elsif extensions.crypt(array_to_string(p_secret, ','), s.secret_hash) <> s.secret_hash then
    tries := s.wrong_tries + 1;
    -- After every 5 wrong tries: wait 5 minutes, then 10, 20, 40 and at most 60.
    update quest.students set wrong_tries = tries,
      locked_until = case when tries % 5 = 0 then now() + least(60, 5 * 2 ^ least(tries / 5 - 1, 6)) * interval '1 minute' end
      where id = s.id;
    return '{"status":"no_match"}';
  end if;
  update quest.students set wrong_tries = 0, locked_until = null, last_activity = now() where id = s.id;
  update quest.classes set last_activity = now() where id = c.id;
  return jsonb_build_object('status', 'ok', 'token', quest.sign_in(s.id));
end $$;

-- Saves what changed on the device. With p_all it also returns everything stored for this student.
create or replace function public.quest_sync(p_token text, p_changes jsonb default '{}', p_all boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  hash text := encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  s quest.students;
  c quest.classes;
  m record;
  at timestamptz;
begin
  select st.* into s from quest.students st join quest.student_sessions x on x.student_id = st.id where x.token_hash = hash;
  if s.id is null then return '{"status":"signed_out"}'; end if;
  select * into c from quest.classes where id = s.class_id;
  if c.closed then return '{"status":"closed"}'; end if;
  if jsonb_typeof(p_changes) <> 'object' or (select count(*) from jsonb_object_keys(p_changes)) > 60 or length(p_changes::text) > 2000000 then
    return '{"status":"bad"}';
  end if;
  for m in select key, value from jsonb_each(p_changes) loop
    continue when m.key !~ '^(w[1-8]-m[1-6]|w[1-8]-free|free-[1-8])$' or length(m.value ->> 'work') > 100000;
    at := least(now(), to_timestamp(coalesce((m.value ->> 'at')::float8, 0) / 1000));
    insert into quest.progress as p (student_id, mission_id, goal, blocks, bonus, attempts, fail_streak, work, updated_at)
    values (s.id, m.key, coalesce((m.value #>> '{stars,goal}')::boolean, false), coalesce((m.value #>> '{stars,blocks}')::boolean, false),
      coalesce((m.value #>> '{stars,bonus}')::boolean, false), least(greatest(coalesce((m.value ->> 'attempts')::int, 0), 0), 100000),
      least(greatest(coalesce((m.value ->> 'failStreak')::int, 0), 0), 100000), coalesce(m.value -> 'work', '{}'), at)
    on conflict (student_id, mission_id) do update set
      -- Stars are never taken away. The newest work wins.
      goal = p.goal or excluded.goal, blocks = p.blocks or excluded.blocks, bonus = p.bonus or excluded.bonus,
      attempts = greatest(p.attempts, excluded.attempts),
      fail_streak = case when excluded.updated_at >= p.updated_at then excluded.fail_streak else p.fail_streak end,
      work = case when excluded.updated_at >= p.updated_at then excluded.work else p.work end,
      updated_at = greatest(p.updated_at, excluded.updated_at);
  end loop;
  update quest.student_sessions set last_used = now() where token_hash = hash;
  if p_changes <> '{}' then
    update quest.students set last_activity = now() where id = s.id;
    update quest.classes set last_activity = now() where id = c.id;
  end if;
  return jsonb_build_object('status', 'ok', 'band', c.age_band, 'unlocked', to_jsonb(s.unlocked)) || case when p_all then jsonb_build_object('missions', (
    select coalesce(jsonb_object_agg(mission_id, jsonb_build_object('stars', jsonb_build_object('goal', goal, 'blocks', blocks, 'bonus', bonus),
      'attempts', attempts, 'failStreak', fail_streak, 'work', work, 'at', floor(extract(epoch from updated_at) * 1000))), '{}')
    from quest.progress where student_id = s.id)) else '{}' end;
end $$;

create or replace function public.quest_leave(p_token text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from quest.student_sessions where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

------------------------------------------------------------------ teachers
-- These run with the teacher's own rights, so row-level security decides what they reach.

create or replace function public.quest_teacher_home() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not quest.is_teacher() then return '{"approved":false}'; end if;
  perform quest.clean_up(); -- also runs every night; this covers a project that was asleep
  return jsonb_build_object('approved', true, 'classes', (
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code, 'band', c.age_band, 'closed', c.closed,
      'lastActivity', c.last_activity, 'students', (select count(*) from quest.students s where s.class_id = c.id)) order by c.closed, c.created_at desc), '[]')
    from quest.classes c where c.teacher_id = auth.uid()));
end $$;

create or replace function public.quest_create_class(p_name text, p_band text) returns uuid
language sql volatile set search_path = '' as $$
  insert into quest.classes (name, age_band) values (btrim(p_name), p_band) returning id;
$$;

create or replace function public.quest_class(p_class uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code, 'band', c.age_band, 'closed', c.closed, 'lastActivity', c.last_activity,
    'students', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nickname', s.nickname, 'unlocked', to_jsonb(s.unlocked), 'lastActivity', s.last_activity,
      'missions', (select coalesce(jsonb_object_agg(p.mission_id, jsonb_build_object('stars', jsonb_build_object('goal', p.goal, 'blocks', p.blocks, 'bonus', p.bonus),
        'attempts', p.attempts, 'failStreak', p.fail_streak)), '{}') from quest.progress p where p.student_id = s.id)) order by s.nickname), '[]')
      from quest.students s where s.class_id = c.id))
  from quest.classes c where c.id = p_class;
$$;

create or replace function public.quest_student_work(p_student uuid, p_mission text) returns jsonb
language sql stable set search_path = '' as $$
  select work from quest.progress where student_id = p_student and mission_id = p_mission;
$$;

create or replace function public.quest_unlock(p_student uuid, p_worlds int[]) returns boolean
language sql volatile set search_path = '' as $$
  with done as (update quest.students set unlocked = p_worlds where id = p_student returning 1) select exists (select 1 from done);
$$;

create or replace function public.quest_remove_student(p_student uuid) returns boolean
language sql volatile set search_path = '' as $$
  with done as (delete from quest.students where id = p_student returning 1) select exists (select 1 from done);
$$;

create or replace function public.quest_set_closed(p_class uuid, p_closed boolean) returns boolean
language sql volatile set search_path = '' as $$
  with done as (update quest.classes set closed = p_closed where id = p_class returning 1) select exists (select 1 from done);
$$;

create or replace function public.quest_delete_class(p_class uuid) returns boolean
language sql volatile set search_path = '' as $$
  with done as (delete from quest.classes where id = p_class returning 1) select exists (select 1 from done);
$$;

-- Needs more rights than a teacher has, so it checks the owner itself. Also signs the student out everywhere.
create or replace function public.quest_reset_secret(p_student uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not quest.is_teacher() or not exists (
    select 1 from quest.students s join quest.classes c on c.id = s.class_id where s.id = p_student and c.teacher_id = auth.uid()
  ) then return false; end if;
  update quest.students set secret_hash = null, wrong_tries = 0, locked_until = null where id = p_student;
  delete from quest.student_sessions where student_id = p_student;
  return true;
end $$;

------------------------------------------------------------------ who may call what

revoke execute on all functions in schema quest from public, anon, authenticated;
grant execute on function quest.is_teacher(), quest.new_code() to authenticated;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as name, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'quest\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.name);
    execute format('grant execute on function %s to %s', f.name,
      case when f.proname in ('quest_join', 'quest_return', 'quest_sync', 'quest_leave') then 'anon, authenticated' else 'authenticated' end);
  end loop;
end $$;

commit;

-- Every night: remove classes that have been quiet for 12 months.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('robot-quest-clean-up', '17 3 * * *', 'select quest.clean_up()');
exception when others then
  raise notice 'The nightly clean-up could not be scheduled: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
select 'Robot Quest is ready' as result,
  case when to_regnamespace('cron') is null then 'NOT scheduled: tell Claude' else 'scheduled' end as nightly_clean_up,
  (select count(*) from quest.approved_teachers) as approved_teachers;
