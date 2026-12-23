-- Skills Academy: схема PostgreSQL. Скрипт идемпотентен и применяется при старте сервера.

create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  login         text not null unique,
  full_name     text not null,
  password_hash text not null,
  role          text check (role in ('competitor', 'expert')),
  created_at    timestamptz not null default now()
);

alter table users add column if not exists is_admin boolean not null default false;
alter table users add column if not exists must_change_password boolean not null default false;

create table if not exists sessions (
  token_hash text primary key,
  user_id    uuid not null references users on delete cascade,
  expires_at timestamptz not null
);

create table if not exists app_secrets (
  name  text primary key,
  value text not null
);

create table if not exists lesson_progress (
  user_id      uuid not null references users on delete cascade,
  role         text not null check (role in ('competitor', 'expert')),
  lesson_id    text not null,
  completed_at timestamptz,
  best_correct int not null default 0,
  total        int not null,
  tries        int not null default 0,
  primary key (user_id, role, lesson_id)
);

create table if not exists quiz_results (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users on delete cascade,
  role       text not null,
  lesson_id  text not null,
  correct    int not null,
  total      int not null,
  answers    jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists exam_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users on delete cascade,
  role          text not null check (role in ('competitor', 'expert')),
  questions     jsonb not null,
  -- ключ ответов: уходит клиенту только после завершения попытки
  answer_key    jsonb not null,
  answers       jsonb not null default '{}',
  current_index int not null default 0,
  started_at    timestamptz not null default now(),
  deadline_at   timestamptz not null,
  finished_at   timestamptz,
  pass_percent  int not null,
  correct       int,
  total         int not null,
  passed        boolean
);
create unique index if not exists exam_one_open on exam_attempts (user_id, role) where finished_at is null;

create table if not exists achievements (
  user_id     uuid not null references users on delete cascade,
  key         text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, key)
);

create table if not exists certificates (
  number     text primary key,
  user_id    uuid not null references users on delete cascade,
  attempt_id uuid not null unique references exam_attempts on delete cascade,
  role       text not null,
  full_name  text not null,
  correct    int not null,
  total      int not null,
  issued_at  timestamptz not null default now()
);

-- Журнал действий администратора. Роли skills_app таблица недоступна.
create table if not exists admin_log (
  id         bigint generated always as identity primary key,
  admin_id   uuid not null references users on delete cascade,
  user_id    uuid not null references users on delete cascade,
  action     text not null,
  created_at timestamptz not null default now()
);

-- Row Level Security. Все запросы от имени пользователя идут под ролью skills_app.
do $$
begin
  if not exists (select from pg_roles where rolname = 'skills_app') then
    create role skills_app nologin;
  end if;
  if not pg_has_role(current_user, 'skills_app', 'member') then
    execute format('grant skills_app to %I', current_user);
  end if;
exception
  when duplicate_object or unique_violation then null;
end $$;

grant usage on schema public to skills_app;
grant select (id, login, full_name, role, is_admin, must_change_password), update (full_name, role) on users to skills_app;
grant select, insert, update on lesson_progress, exam_attempts to skills_app;
grant select, insert on quiz_results, achievements, certificates to skills_app;

alter table users enable row level security;
alter table sessions enable row level security;
alter table app_secrets enable row level security;
alter table lesson_progress enable row level security;
alter table quiz_results enable row level security;
alter table exam_attempts enable row level security;
alter table achievements enable row level security;
alter table certificates enable row level security;
alter table admin_log enable row level security;

drop policy if exists own_user on users;
create policy own_user on users to skills_app
  using (id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (id = nullif(current_setting('app.user_id', true), '')::uuid);

do $$
declare t text;
begin
  foreach t in array array['lesson_progress', 'quiz_results', 'exam_attempts', 'achievements', 'certificates'] loop
    execute format('drop policy if exists own_rows on %I', t);
    execute format(
      'create policy own_rows on %I to skills_app
         using (user_id = nullif(current_setting(''app.user_id'', true), '''')::uuid)
         with check (user_id = nullif(current_setting(''app.user_id'', true), '''')::uuid)', t);
  end loop;
end $$;

-- Компетенции. Доступ только у владельца базы: сервер сам проверяет, кто что может видеть.
create table if not exists competencies (
  id                uuid primary key default gen_random_uuid(),
  sector            text not null,
  name_ru           text not null,
  name_kk           text not null default '',
  short_ru          text not null default '',
  short_kk          text not null default '',
  intro_ru          text not null default '',
  intro_kk          text not null default '',
  enrollment_open   boolean not null default true,
  archived          boolean not null default false,
  sort              int not null default 0,
  created_at        timestamptz not null default now()
);

-- Эксперт закрепляется за компетенцией администратором; экспертов может быть несколько.
create table if not exists competency_experts (
  competency_id uuid not null references competencies on delete cascade,
  user_id       uuid not null references users on delete cascade,
  assigned_at   timestamptz not null default now(),
  contact       text not null default '',
  primary key (competency_id, user_id)
);

alter table competency_experts add column if not exists contact text not null default '';

-- Студент состоит не более чем в одной компетенции (user_id — первичный ключ).
create table if not exists competency_members (
  user_id       uuid primary key references users on delete cascade,
  competency_id uuid not null references competencies,
  phone         text not null,
  joined_at     timestamptz not null default now()
);
create index if not exists competency_members_by_competency on competency_members (competency_id);

create table if not exists competency_files (
  id            uuid primary key default gen_random_uuid(),
  competency_id uuid not null references competencies on delete cascade,
  name          text not null,
  size          int not null,
  year          int,
  kind          text not null default 'other',
  description   text not null default '',
  data          bytea not null,
  uploaded_by   uuid references users on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists competency_files_by_competency on competency_files (competency_id);
-- у баз, созданных до появления видов материалов
alter table competency_files add column if not exists kind text not null default 'other';

-- Журнал выбора компетенций: запись, смена, смена только телефона.
create table if not exists competency_log (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references users on delete cascade,
  competency_id uuid not null references competencies,
  from_id       uuid references competencies,
  action        text not null,
  created_at    timestamptz not null default now()
);

-- Телефон конкурсанта для связи с экспертами: вводится при регистрации. Роли skills_app недоступен.
alter table users add column if not exists phone text;
-- у прежних аккаунтов телефон был только в записи на компетенцию
update users u set phone = m.phone from competency_members m where m.user_id = u.id and u.phone is null;

-- Календарь подготовки: даты отбора, сборов, чемпионата. Видят все, правят эксперты и администратор.
create table if not exists competency_events (
  id            uuid primary key default gen_random_uuid(),
  competency_id uuid not null references competencies on delete cascade,
  day           date not null,
  title_ru      text not null,
  title_kk      text not null default '',
  created_by    uuid references users on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists competency_events_by_competency on competency_events (competency_id, day);
-- регулярные занятия: вместо даты дни недели (1 — понедельник … 7 — воскресенье); время по желанию
alter table competency_events alter column day drop not null;
alter table competency_events add column if not exists weekdays smallint[];
alter table competency_events add column if not exists time_from text;
alter table competency_events add column if not exists time_to text;

-- Полезные ссылки в материалах: видео, курсы, документация.
create table if not exists competency_links (
  id            uuid primary key default gen_random_uuid(),
  competency_id uuid not null references competencies on delete cascade,
  title         text not null,
  url           text not null,
  description   text not null default '',
  created_by    uuid references users on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists competency_links_by_competency on competency_links (competency_id);

alter table competencies enable row level security;
alter table competency_experts enable row level security;
alter table competency_members enable row level security;
alter table competency_files enable row level security;
alter table competency_log enable row level security;
alter table competency_events enable row level security;
alter table competency_links enable row level security;
