-- 希望時間帯（工程8-2、docs/design.md 4章・5章）
--
-- 保護者は面談枠ではなく「希望時間帯」（30分・60分単位）で希望を答え、
-- システムがその時間帯に収まる面談枠を割り当てる。面談は時間帯の中で始まって終わる。
--
-- 元に戻すSQL：supabase/recovery/revert_choice_windows.sql

------------------------------------------------------------------------------
-- 古い形式（面談枠ごとの希望）のデータを残したまま形を変えない（2026年12月15日承認のA案）。
-- 適用の前に、テスト用の案件を削除しておく。案件が残っていれば、何も変えずに止まる。
------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from public.events) then
    raise exception 'events_must_be_empty_before_choice_windows';
  end if;
end
$$;

------------------------------------------------------------------------------
-- テーブル
------------------------------------------------------------------------------

-- 希望時間帯の単位。面談が1つも収まらない時間帯ができないよう、面談時間以上にする。
alter table public.events
  add column choice_window_minutes integer not null default 60
    check (choice_window_minutes in (30, 60)),
  add check (choice_window_minutes >= meeting_minutes);

-- 希望時間帯。各日の開始時刻から単位ごとに区切り、面談枠が1つ以上収まるものだけを置く。
create table public.choice_windows (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unique (event_id, id),
  check (starts_at < ends_at),
  exclude using gist (event_id with =, tstzrange(starts_at, ends_at) with &&)
);

-- 面談枠は、ちょうど1つの希望時間帯に属する（時間帯の中で始まって終わる）。
alter table public.slots
  add column window_id uuid not null,
  add foreign key (event_id, window_id)
    references public.choice_windows (event_id, id) on delete cascade;
create index on public.slots (event_id, window_id);

-- 希望は時間帯で持つ。同じ時間帯を二重に選べない。
alter table public.response_choices drop column slot_id;
alter table public.response_choices
  add column window_id uuid not null,
  add unique (child_id, window_id),
  add foreign key (event_id, window_id)
    references public.choice_windows (event_id, id) on delete cascade;
create index on public.response_choices (event_id, window_id);

------------------------------------------------------------------------------
-- 権限とRLS：ほかのテーブルと同じ。先生は自分の案件の行を読むだけで、書き込みはDB関数で行う。
------------------------------------------------------------------------------

revoke all on public.choice_windows from public, anon, authenticated, service_role;
grant select on public.choice_windows to authenticated;

alter table public.choice_windows enable row level security;
create policy owner_select on public.choice_windows for select to authenticated
  using (event_id in (select id from public.events));

------------------------------------------------------------------------------
-- 面談案件の設定
------------------------------------------------------------------------------

-- 変更点：希望時間帯の区切りと、面談枠が時間帯に収まることも調べる。
create or replace function private.has_invalid_slot(p_event public.events)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.slots s
    where s.event_id = p_event.id
      and (
        s.ends_at - s.starts_at <> make_interval(mins => p_event.meeting_minutes)
        or not exists (
          select 1
          from public.event_days d
          where d.event_id = p_event.id
            and s.starts_at >= (d.date + d.start_time) at time zone 'Asia/Tokyo'
            and s.ends_at <= (d.date + d.end_time) at time zone 'Asia/Tokyo'
        )
        or exists (
          select 1
          from public.event_breaks b
          join public.event_days d on d.id = b.event_day_id
          where b.event_id = p_event.id
            and (d.date + b.start_time) at time zone 'Asia/Tokyo' < s.ends_at
            and s.starts_at < (d.date + b.end_time) at time zone 'Asia/Tokyo'
        )
        or exists (
          select 1
          from public.slots later
          where later.event_id = p_event.id
            and later.starts_at > s.starts_at
            and later.starts_at < s.ends_at + make_interval(mins => p_event.buffer_minutes)
        )
        -- 面談は、属する希望時間帯の中で始まって終わる。
        or not exists (
          select 1
          from public.choice_windows w
          where w.id = s.window_id
            and s.starts_at >= w.starts_at
            and s.ends_at <= w.ends_at
        )
      )
  )
  -- 希望時間帯は、実施日の開始時刻から単位ごとの区切りにあり、最後は終了時刻までで、
  -- 面談枠が1つ以上ある。
  or exists (
    select 1
    from public.choice_windows w
    where w.event_id = p_event.id
      and (
        not exists (
          select 1
          from public.event_days d
          cross join lateral (
            select
              (d.date + d.start_time) at time zone 'Asia/Tokyo' as day_start,
              (d.date + d.end_time) at time zone 'Asia/Tokyo' as day_end
          ) t
          where d.event_id = p_event.id
            and w.starts_at >= t.day_start
            and w.starts_at < t.day_end
            and extract(epoch from w.starts_at - t.day_start)::bigint
              % (p_event.choice_window_minutes * 60) = 0
            and w.ends_at = least(
              w.starts_at + make_interval(mins => p_event.choice_window_minutes),
              t.day_end
            )
        )
        or not exists (select 1 from public.slots s where s.window_id = w.id)
      )
  )
$$;

-- 変更点：希望時間帯を置き換え、面談枠を時間帯ごとに作る。
-- p_settings.windows：[{ starts_at, ends_at, slots: [{ starts_at, ends_at }] }]
create or replace function private.replace_days_and_slots(p_event_id uuid, p_settings jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_day jsonb;
  v_day_id uuid;
  v_window jsonb;
  v_window_id uuid;
begin
  delete from public.event_days d where d.event_id = p_event_id;
  -- 面談枠は、属する時間帯とともに消える。
  delete from public.choice_windows w where w.event_id = p_event_id;

  for v_day in select * from jsonb_array_elements(p_settings -> 'days') loop
    insert into public.event_days (event_id, date, start_time, end_time)
    values (
      p_event_id,
      (v_day ->> 'date')::date,
      (v_day ->> 'start_time')::time,
      (v_day ->> 'end_time')::time
    )
    returning id into v_day_id;

    insert into public.event_breaks (event_id, event_day_id, start_time, end_time)
    select p_event_id, v_day_id, b.start_time, b.end_time
    from jsonb_to_recordset(v_day -> 'breaks') as b (start_time time, end_time time);
  end loop;

  for v_window in select * from jsonb_array_elements(p_settings -> 'windows') loop
    insert into public.choice_windows (event_id, starts_at, ends_at)
    values (
      p_event_id,
      (v_window ->> 'starts_at')::timestamptz,
      (v_window ->> 'ends_at')::timestamptz
    )
    returning id into v_window_id;

    insert into public.slots (event_id, window_id, starts_at, ends_at)
    select p_event_id, v_window_id, s.starts_at, s.ends_at
    from jsonb_to_recordset(v_window -> 'slots') as s (starts_at timestamptz, ends_at timestamptz);
  end loop;
end
$$;

-- 変更点：希望時間帯の単位を保存し、面談枠は時間帯の中から数える。
-- 必須の希望数が時間帯の数より多いと回答できないため、保存しない。
create or replace function private.save_event_settings(p_event_id uuid, p_settings jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_first_slot_at timestamptz;
  v_last_slot_at timestamptz;
  v_slot_count integer;
  v_window_count integer;
begin
  select min(s.starts_at), max(s.starts_at), count(*)
  into v_first_slot_at, v_last_slot_at, v_slot_count
  from jsonb_array_elements(p_settings -> 'windows') as w (value),
    jsonb_to_recordset(w.value -> 'slots') as s (starts_at timestamptz);
  v_window_count := coalesce(jsonb_array_length(p_settings -> 'windows'), 0);

  insert into public.events as e (
    id, owner_id, title, class_name, planned_child_count, answer_deadline,
    meeting_minutes, buffer_minutes, choice_window_minutes,
    max_choices, required_choices, auto_end_at
  )
  values (
    p_event_id,
    auth.uid(),
    p_settings ->> 'title',
    p_settings ->> 'class_name',
    (p_settings ->> 'planned_child_count')::integer,
    (p_settings ->> 'answer_deadline')::timestamptz,
    (p_settings ->> 'meeting_minutes')::integer,
    (p_settings ->> 'buffer_minutes')::integer,
    (p_settings ->> 'choice_window_minutes')::integer,
    (p_settings ->> 'max_choices')::integer,
    (p_settings ->> 'required_choices')::integer,
    private.get_abandoned_auto_end_at(v_last_slot_at, now())
  )
  on conflict (id) do update set
    title = excluded.title,
    class_name = excluded.class_name,
    planned_child_count = excluded.planned_child_count,
    answer_deadline = excluded.answer_deadline,
    meeting_minutes = excluded.meeting_minutes,
    buffer_minutes = excluded.buffer_minutes,
    choice_window_minutes = excluded.choice_window_minutes,
    max_choices = excluded.max_choices,
    required_choices = excluded.required_choices,
    auto_end_at = private.get_abandoned_auto_end_at(v_last_slot_at, e.created_at)
  returning e.* into v_event;

  perform private.replace_days_and_slots(p_event_id, p_settings);

  -- 日付の誤りで、保存した瞬間に自動終了して編集できなくなることも防ぐ。
  if v_slot_count > 300
    or private.has_invalid_slot(v_event)
    or private.has_reached(v_event.auto_end_at, now())
  then
    raise exception 'invalid_settings';
  end if;
  if v_slot_count > 0 and v_window_count < v_event.required_choices then
    raise exception 'not_enough_windows';
  end if;
  if v_event.answer_deadline >= v_first_slot_at then
    raise exception 'deadline_not_before_first_slot';
  end if;
exception
  -- 制約違反の詳細には入力値が含まれるため、コードに置き換えてログに残さない。
  when integrity_constraint_violation or data_exception then
    raise exception 'invalid_settings';
end
$$;

------------------------------------------------------------------------------
-- 保護者の回答
------------------------------------------------------------------------------

-- 変更点：選べるのは希望時間帯。面談時間も返す（「時間帯の中で○分の面談を決めます」の案内に使う）。
create or replace function public.get_survey(p_token_hash text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_link record;
  v_event public.events;
  v_is_open boolean;
begin
  select * into v_link from private.find_available_link(p_token_hash, now());
  if not found then
    return null;
  end if;

  select e.* into v_event from public.events e where e.id = v_link.event_id;
  v_is_open := private.is_answer_open(v_event, now());

  return jsonb_build_object(
    'link_id', v_link.link_id,
    'child_name', (select c.name from public.children c where c.id = v_link.child_id),
    'title', v_event.title,
    'class_name', v_event.class_name,
    'view', case
      when v_event.status = 'confirmed' then 'confirmed'
      when v_is_open then 'open'
      else 'closed'
    end,
    'answer_deadline', v_event.answer_deadline,
    'meeting_minutes', v_event.meeting_minutes,
    'max_choices', v_event.max_choices,
    'required_choices', v_event.required_choices,
    -- 選べる時間帯は、受付中だけ返す。時間帯ごとの枠数は返さない。
    'windows', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', w.id, 'starts_at', w.starts_at, 'ends_at', w.ends_at)
          order by w.starts_at
        ),
        '[]'
      )
      from public.choice_windows w
      where v_is_open and w.event_id = v_event.id
    ),
    -- 第1希望から順に並べる。未回答なら空
    'choices', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('window_id', w.id, 'starts_at', w.starts_at, 'ends_at', w.ends_at)
          order by r.rank
        ),
        '[]'
      )
      from public.response_choices r
      join public.choice_windows w on w.id = r.window_id
      where r.child_id = v_link.child_id
    ),
    -- 確定前の割り当ては見せない。
    'meeting', (
      select jsonb_build_object('starts_at', s.starts_at, 'ends_at', s.ends_at)
      from public.assignments a
      join public.slots s on s.id = a.slot_id
      where v_event.status = 'confirmed' and a.child_id = v_link.child_id
    )
  );
end
$$;

-- 変更点：希望時間帯のIDを受け取る（引数の型が同じため、名前の変更だけで置き換えられない）。
drop function public.submit_response(text, uuid[]);

-- 回答を保存する。前の回答があれば、まるごと置き換える。
-- p_window_ids：第1希望から順に並べた希望時間帯のID
create function public.submit_response(p_token_hash text, p_window_ids uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_link record;
  v_now timestamptz;
  v_count integer := coalesce(cardinality(p_window_ids), 0);
begin
  select e.* into v_event
  from public.events e
  where e.id = (select l.event_id from public.access_links l where l.token_hash = p_token_hash)
  for update;

  -- ロックを待つ間に、再発行・締切・終了が起きていないかを確認する。
  v_now := clock_timestamp();
  select * into v_link from private.find_available_link(p_token_hash, v_now);
  if not found then
    raise exception 'link_unavailable';
  end if;
  if not private.is_answer_open(v_event, v_now) then
    raise exception 'deadline_passed';
  end if;

  if v_count not between v_event.required_choices and v_event.max_choices then
    raise exception 'invalid_choice_count';
  end if;
  -- 件数が合わなければ、重複・他の案件の時間帯・存在しない時間帯のいずれかが含まれる。
  if v_count <> (
    select count(*)
    from public.choice_windows w
    where w.event_id = v_event.id and w.id = any (p_window_ids)
  ) then
    raise exception 'invalid_choices';
  end if;

  insert into public.responses (child_id, event_id)
  values (v_link.child_id, v_event.id)
  on conflict (child_id) do update set updated_at = v_now;

  delete from public.response_choices r where r.child_id = v_link.child_id;
  insert into public.response_choices (child_id, rank, event_id, window_id)
  select v_link.child_id, c.rank, v_event.id, c.window_id
  from unnest(p_window_ids) with ordinality as c (window_id, rank);
end
$$;

revoke execute on function public.submit_response(text, uuid[])
from public, anon, authenticated, service_role;
grant execute on function public.submit_response(text, uuid[]) to service_role;

------------------------------------------------------------------------------
-- 日程調整：希望順位は、割り当てる枠が属する希望時間帯の順位。
------------------------------------------------------------------------------

-- 変更点：希望した時間帯に属する枠だけを受け付ける。
-- p_assignments：[{ "child_id": ..., "slot_id": ... }]
create or replace function public.save_auto_schedule(
  p_event_id uuid,
  p_expected_version integer,
  p_assignments jsonb,
  p_algorithm_version integer
)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_assigned_count integer;
  v_rank_total integer;
  v_answered_count integer;
begin
  v_event := private.lock_schedule(p_event_id, p_expected_version);

  -- 対象の園児が希望した時間帯の枠だけを受け付け、園児と枠の重複を拒否する。
  if exists (
    select 1
    from jsonb_to_recordset(p_assignments) as n (child_id uuid, slot_id uuid)
    left join public.slots s on s.id = n.slot_id and s.event_id = p_event_id
    left join public.response_choices r
      on r.event_id = p_event_id and r.child_id = n.child_id and r.window_id = s.window_id
    left join public.children c on c.id = r.child_id and not c.is_excluded
    where c.id is null
  ) or (
    select count(*) <> count(distinct n.child_id) or count(*) <> count(distinct n.slot_id)
    from jsonb_to_recordset(p_assignments) as n (child_id uuid, slot_id uuid)
  ) then
    raise exception 'invalid_assignment';
  end if;

  delete from public.assignments a where a.event_id = p_event_id;
  insert into public.assignments (child_id, event_id, slot_id, source, choice_rank)
  select n.child_id, p_event_id, n.slot_id, 'auto', r.rank
  from jsonb_to_recordset(p_assignments) as n (child_id uuid, slot_id uuid)
  join public.slots s on s.id = n.slot_id
  join public.response_choices r on r.child_id = n.child_id and r.window_id = s.window_id;

  select count(*), coalesce(sum(a.choice_rank), 0)
  into v_assigned_count, v_rank_total
  from public.assignments a
  where a.event_id = p_event_id;

  select count(*) into v_answered_count
  from public.responses r
  join public.children c on c.id = r.child_id
  where r.event_id = p_event_id and not c.is_excluded;

  insert into public.adjustment_runs (
    event_id, seed, algorithm_version, assigned_count, unassigned_count, rank_total
  )
  values (
    p_event_id, v_event.lottery_seed, p_algorithm_version,
    v_assigned_count, v_answered_count - v_assigned_count, v_rank_total
  );

  return private.bump_schedule_version(p_event_id);
end
$$;

-- 変更点：希望順位と希望外の判定を、枠が属する時間帯で行う。
-- p_changes：[{ "child_id": ..., "slot_id": ...（null なら割り当てを外す）, "is_agreed": ... }]
create or replace function public.save_manual_assignments(
  p_event_id uuid,
  p_expected_version integer,
  p_changes jsonb
)
returns integer
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_schedule(p_event_id, p_expected_version);

  if exists (
    select 1
    from jsonb_to_recordset(p_changes) as n (child_id uuid, slot_id uuid)
    left join public.children c
      on c.id = n.child_id and c.event_id = p_event_id and not c.is_excluded
    left join public.slots s on s.id = n.slot_id and s.event_id = p_event_id
    where c.id is null or (n.slot_id is not null and s.id is null)
  ) or (
    select count(*) <> count(distinct n.child_id)
    from jsonb_to_recordset(p_changes) as n (child_id uuid)
  ) then
    raise exception 'invalid_assignment';
  end if;

  -- 希望外（希望した時間帯に属さない枠）には、保護者との合意の確認が必要
  if exists (
    select 1
    from jsonb_to_recordset(p_changes) as n (child_id uuid, slot_id uuid, is_agreed boolean)
    left join public.slots s on s.id = n.slot_id
    left join public.response_choices r
      on r.child_id = n.child_id and r.window_id = s.window_id
    where n.slot_id is not null and r.rank is null and n.is_agreed is not true
  ) then
    raise exception 'agreement_required';
  end if;

  delete from public.assignments a
  using jsonb_to_recordset(p_changes) as n (child_id uuid)
  where a.child_id = n.child_id;

  if exists (
    select 1
    from jsonb_to_recordset(p_changes) as n (slot_id uuid)
    join public.assignments a on a.event_id = p_event_id and a.slot_id = n.slot_id
  ) or (
    select count(n.slot_id) <> count(distinct n.slot_id)
    from jsonb_to_recordset(p_changes) as n (slot_id uuid)
  ) then
    raise exception 'slot_taken';
  end if;

  insert into public.assignments (
    child_id, event_id, slot_id, source, choice_rank, off_preference_agreed_at
  )
  select
    n.child_id, p_event_id, n.slot_id, 'manual', r.rank,
    case when r.rank is null then clock_timestamp() end
  from jsonb_to_recordset(p_changes) as n (child_id uuid, slot_id uuid)
  join public.slots s on s.id = n.slot_id
  left join public.response_choices r
    on r.child_id = n.child_id and r.window_id = s.window_id
  where n.slot_id is not null;

  return private.bump_schedule_version(p_event_id);
end
$$;
