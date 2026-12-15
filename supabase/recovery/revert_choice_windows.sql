-- 20261215100000_choice_windows.sql を元に戻す。
--
-- 実行には事前承認が必要。先に、希望時間帯を使うアプリの変更を元に戻しておく。
-- 時間帯で受けた希望は面談枠ごとの希望に戻せないため、面談案件が残っていれば何も変えずに止まる。

begin;

do $$
begin
  if exists (select 1 from public.events) then
    raise exception 'events_must_be_empty_before_reverting_choice_windows';
  end if;
end
$$;

-- 関数を先に戻す（新しい列を参照しなくなってから列を消す）。
drop function public.submit_response(text, uuid[]);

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
      )
  )
$$;

create or replace function private.replace_days_and_slots(p_event_id uuid, p_settings jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_day jsonb;
  v_day_id uuid;
begin
  delete from public.event_days d where d.event_id = p_event_id;
  delete from public.slots s where s.event_id = p_event_id;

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

  insert into public.slots (event_id, starts_at, ends_at)
  select p_event_id, s.starts_at, s.ends_at
  from jsonb_to_recordset(p_settings -> 'slots') as s (starts_at timestamptz, ends_at timestamptz);
end
$$;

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
begin
  select min(s.starts_at), max(s.starts_at), count(*)
  into v_first_slot_at, v_last_slot_at, v_slot_count
  from jsonb_to_recordset(p_settings -> 'slots') as s (starts_at timestamptz);

  insert into public.events as e (
    id, owner_id, title, class_name, planned_child_count, answer_deadline,
    meeting_minutes, buffer_minutes, max_choices, required_choices, auto_end_at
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
  if v_event.answer_deadline >= v_first_slot_at then
    raise exception 'deadline_not_before_first_slot';
  end if;
exception
  -- 制約違反の詳細には入力値が含まれるため、コードに置き換えてログに残さない。
  when integrity_constraint_violation or data_exception then
    raise exception 'invalid_settings';
end
$$;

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
    'max_choices', v_event.max_choices,
    'required_choices', v_event.required_choices,
    -- 選べる枠は、受付中だけ返す。
    'slots', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', s.id, 'starts_at', s.starts_at, 'ends_at', s.ends_at)
          order by s.starts_at
        ),
        '[]'
      )
      from public.slots s
      where v_is_open and s.event_id = v_event.id
    ),
    -- 第1希望から順に並べる。未回答なら空
    'choices', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('slot_id', s.id, 'starts_at', s.starts_at, 'ends_at', s.ends_at)
          order by r.rank
        ),
        '[]'
      )
      from public.response_choices r
      join public.slots s on s.id = r.slot_id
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

create function public.submit_response(p_token_hash text, p_slot_ids uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_link record;
  v_now timestamptz;
  v_count integer := coalesce(cardinality(p_slot_ids), 0);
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
  -- 件数が合わなければ、重複・他の案件の枠・存在しない枠のいずれかが含まれる。
  if v_count <> (
    select count(*)
    from public.slots s
    where s.event_id = v_event.id and s.id = any (p_slot_ids)
  ) then
    raise exception 'invalid_choices';
  end if;

  insert into public.responses (child_id, event_id)
  values (v_link.child_id, v_event.id)
  on conflict (child_id) do update set updated_at = v_now;

  delete from public.response_choices r where r.child_id = v_link.child_id;
  insert into public.response_choices (child_id, rank, event_id, slot_id)
  select v_link.child_id, c.rank, v_event.id, c.slot_id
  from unnest(p_slot_ids) with ordinality as c (slot_id, rank);
end
$$;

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

  -- 対象の園児が希望した枠だけを受け付け、園児と枠の重複を拒否する。
  if exists (
    select 1
    from jsonb_to_recordset(p_assignments) as n (child_id uuid, slot_id uuid)
    left join public.response_choices r
      on r.event_id = p_event_id and r.child_id = n.child_id and r.slot_id = n.slot_id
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
  select r.child_id, p_event_id, r.slot_id, 'auto', r.rank
  from jsonb_to_recordset(p_assignments) as n (child_id uuid, slot_id uuid)
  join public.response_choices r on r.child_id = n.child_id and r.slot_id = n.slot_id;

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

  -- 希望外の枠には、保護者との合意の確認が必要
  if exists (
    select 1
    from jsonb_to_recordset(p_changes) as n (child_id uuid, slot_id uuid, is_agreed boolean)
    left join public.response_choices r
      on r.child_id = n.child_id and r.slot_id = n.slot_id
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
  left join public.response_choices r
    on r.child_id = n.child_id and r.slot_id = n.slot_id
  where n.slot_id is not null;

  return private.bump_schedule_version(p_event_id);
end
$$;

revoke execute on function public.submit_response(text, uuid[])
from public, anon, authenticated, service_role;
grant execute on function public.submit_response(text, uuid[]) to service_role;

-- 希望を面談枠で持つ形に戻す。
alter table public.response_choices drop column window_id;
alter table public.response_choices
  add column slot_id uuid not null,
  add unique (child_id, slot_id),
  add foreign key (event_id, slot_id)
    references public.slots (event_id, id) on delete cascade;
create index on public.response_choices (event_id, slot_id);

alter table public.slots drop column window_id;
drop table public.choice_windows;
alter table public.events drop column choice_window_minutes;

commit;
