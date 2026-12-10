-- テーブル・RLS・GRANT・期限計算（docs/design.md 4章・5章・11章）

-- 面談枠の重なりを防ぐ制約（exclude）で、案件IDと時間帯を組み合わせるために使う。
create extension if not exists btree_gist with schema extensions;

-- 内部用の関数の置き場所。APIには公開されない。
create schema private;
revoke all on schema private from public;

-- これ以降に作るテーブル・関数は、明示的に許可するまで誰も使えない。
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres
  revoke execute on functions from public;

------------------------------------------------------------------------------
-- 期限計算。src/domain/datetime/expiry.ts と同じ結果になること
--（supabase/tests/parity.test.sql で確認する）。
------------------------------------------------------------------------------

-- その時点の日（日本時間）から p_days 日後の、日本時間0:00
create function private.start_of_jst_day_after(p_instant timestamptz, p_days integer)
returns timestamptz
language sql immutable
set search_path = ''
as $$
  select ((p_instant at time zone 'Asia/Tokyo')::date + p_days)::timestamp
    at time zone 'Asia/Tokyo'
$$;

create function private.get_confirmed_auto_end_at(p_last_meeting_at timestamptz)
returns timestamptz
language sql immutable
set search_path = ''
as $$ select private.start_of_jst_day_after(p_last_meeting_at, 7) $$;

create function private.get_abandoned_auto_end_at(
  p_last_slot_at timestamptz,
  p_created_at timestamptz
)
returns timestamptz
language sql immutable
set search_path = ''
as $$ select private.start_of_jst_day_after(coalesce(p_last_slot_at, p_created_at), 30) $$;

create function private.get_purge_at(p_ended_at timestamptz)
returns timestamptz
language sql immutable
set search_path = ''
as $$ select private.start_of_jst_day_after(p_ended_at, 30) $$;

-- 案件が終了した時点。終了していなければ null
create function private.get_ended_at(
  p_manual_ended_at timestamptz,
  p_auto_end_at timestamptz,
  p_now timestamptz
)
returns timestamptz
language sql immutable
set search_path = ''
as $$
  select case
    when p_manual_ended_at < p_auto_end_at then p_manual_ended_at
    when p_now >= p_auto_end_at then p_auto_end_at
  end
$$;

-- 期限ちょうどの時点で「達した」とする。
create function private.has_reached(p_limit timestamptz, p_now timestamptz)
returns boolean
language sql immutable
set search_path = ''
as $$ select p_now >= p_limit $$;

------------------------------------------------------------------------------
-- テーブル
-- 子のテーブルは (event_id, id) の組で親を参照し、別案件のデータの混在を防ぐ。
------------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  class_name text not null check (char_length(btrim(class_name)) between 1 and 50),
  status text not null default 'preparing'
    check (status in ('preparing', 'collecting', 'adjusting', 'confirmed', 'ended')),
  answer_deadline timestamptz not null check (extract(epoch from answer_deadline) % 300 = 0),
  meeting_minutes integer not null check (meeting_minutes > 0 and meeting_minutes % 5 = 0),
  -- 0分（準備時間なし）も選べる。
  buffer_minutes integer not null check (buffer_minutes >= 0 and buffer_minutes % 5 = 0),
  max_choices integer not null check (max_choices between 1 and 5),
  required_choices integer not null,
  -- 日程を変えるたびに増やす。古い画面からの上書きを防ぐ。
  schedule_version integer not null default 0,
  -- 同等の結果を選ぶ抽選の種。調整開始時に1回だけ作る。
  lottery_seed text,
  confirmed_at timestamptz,
  ended_at timestamptz,
  auto_end_at timestamptz not null,
  -- 個人情報を削除する時点。終了日時から自動で計算されるため、更新漏れが起きない。
  purge_at timestamptz not null
    generated always as (private.get_purge_at(least(ended_at, auto_end_at))) stored,
  created_at timestamptz not null default now(),
  check (required_choices between 1 and max_choices),
  check ((status = 'ended') = (ended_at is not null)),
  check (status not in ('adjusting', 'confirmed') or lottery_seed is not null)
);
create index on public.events (owner_id);
create index on public.events (auto_end_at);
create index on public.events (purge_at);

create table public.event_days (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  date date not null,
  start_time time not null check (extract(epoch from start_time) % 300 = 0),
  end_time time not null
    check (extract(epoch from end_time) % 300 = 0 and end_time < '24:00'),
  unique (event_id, date),
  unique (event_id, id),
  check (start_time < end_time)
);

create table public.event_breaks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  event_day_id uuid not null,
  start_time time not null check (extract(epoch from start_time) % 300 = 0),
  end_time time not null
    check (extract(epoch from end_time) % 300 = 0 and end_time < '24:00'),
  foreign key (event_id, event_day_id)
    references public.event_days (event_id, id) on delete cascade,
  check (start_time < end_time)
);
create index on public.event_breaks (event_id, event_day_id);

create table public.slots (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unique (event_id, id),
  check (starts_at < ends_at),
  -- 同じ案件の枠は、時間帯が重なってはならない。
  exclude using gist (event_id with =, tstzrange(starts_at, ends_at) with &&)
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  is_excluded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (event_id, id)
);

create table public.access_links (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  child_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  distributed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (event_id, child_id)
    references public.children (event_id, id) on delete cascade
);
create index on public.access_links (event_id, child_id);
-- 有効なURLは園児1人に1つまで
create unique index on public.access_links (child_id) where revoked_at is null;

create table public.responses (
  child_id uuid primary key,
  event_id uuid not null,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, child_id),
  foreign key (event_id, child_id)
    references public.children (event_id, id) on delete cascade
);

create table public.response_choices (
  child_id uuid not null,
  rank integer not null check (rank between 1 and 5),
  event_id uuid not null,
  slot_id uuid not null,
  primary key (child_id, rank),
  unique (child_id, slot_id),
  foreign key (event_id, child_id)
    references public.responses (event_id, child_id) on delete cascade,
  foreign key (event_id, slot_id)
    references public.slots (event_id, id) on delete cascade
);
create index on public.response_choices (event_id, child_id);
create index on public.response_choices (event_id, slot_id);

create table public.assignments (
  child_id uuid primary key,
  event_id uuid not null,
  slot_id uuid not null,
  source text not null check (source in ('auto', 'manual')),
  -- 何番目の希望か。希望外なら null
  choice_rank integer check (choice_rank between 1 and 5),
  off_preference_agreed_at timestamptz,
  unique (event_id, child_id),
  -- 1つの枠には1人まで
  unique (event_id, slot_id),
  foreign key (event_id, child_id)
    references public.children (event_id, id) on delete cascade,
  foreign key (event_id, slot_id)
    references public.slots (event_id, id) on delete cascade,
  -- 希望外は、保護者との合意を確認した手動の割り当てに限る。
  check (
    choice_rank is not null
    or (source = 'manual' and off_preference_agreed_at is not null)
  )
);

create table public.adjustment_runs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  seed text not null,
  algorithm_version integer not null,
  assigned_count integer not null,
  unassigned_count integer not null,
  rank_total integer not null,
  executed_at timestamptz not null default now()
);
create index on public.adjustment_runs (event_id);

------------------------------------------------------------------------------
-- GRANT：先生（authenticated）に読み取りだけを許可する。書き込みはDB関数で行う。
------------------------------------------------------------------------------

revoke all on
  public.events, public.event_days, public.event_breaks, public.slots,
  public.children, public.access_links, public.responses,
  public.response_choices, public.assignments, public.adjustment_runs
from public, anon, authenticated, service_role;

grant select on
  public.events, public.event_days, public.event_breaks, public.slots,
  public.children, public.responses, public.response_choices,
  public.assignments, public.adjustment_runs
to authenticated;

-- token_hash は先生にも見せない。
grant select (id, event_id, child_id, distributed_at, revoked_at, created_at)
  on public.access_links to authenticated;

------------------------------------------------------------------------------
-- RLS：先生が読めるのは、自分の案件で、削除の期限前のものだけ。
-- 関連テーブルは「events のRLSで見える案件」に属する行だけを見せる。
------------------------------------------------------------------------------

alter table public.events enable row level security;
alter table public.event_days enable row level security;
alter table public.event_breaks enable row level security;
alter table public.slots enable row level security;
alter table public.children enable row level security;
alter table public.access_links enable row level security;
alter table public.responses enable row level security;
alter table public.response_choices enable row level security;
alter table public.assignments enable row level security;
alter table public.adjustment_runs enable row level security;

create policy owner_select on public.events for select to authenticated
  using (owner_id = (select auth.uid()) and now() < purge_at);

create policy owner_select on public.event_days for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.event_breaks for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.slots for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.children for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.access_links for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.responses for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.response_choices for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.assignments for select to authenticated
  using (event_id in (select id from public.events));
create policy owner_select on public.adjustment_runs for select to authenticated
  using (event_id in (select id from public.events));
