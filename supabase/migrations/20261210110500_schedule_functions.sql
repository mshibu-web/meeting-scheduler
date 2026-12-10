-- 先生用のDB関数：日程の調整・修正・確定・終了（docs/design.md 7章・9章・11章）

-- 調整中の案件をロックし、先生が見ていた日程から変わっていないことを確認する。
create function private.lock_schedule(p_event_id uuid, p_expected_version integer)
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.lock_event(p_event_id, array['adjusting']);
  if v_event.schedule_version is distinct from p_expected_version then
    raise exception 'schedule_changed';
  end if;
  return v_event;
end
$$;

-- 締切後に調整を始める。抽選シードはここで1回だけ作る。
create function public.start_adjusting(p_event_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.lock_event(p_event_id, array['collecting']);
  if not private.has_reached(v_event.answer_deadline, clock_timestamp()) then
    raise exception 'deadline_not_passed';
  end if;
  update public.events e
  set status = 'adjusting', lottery_seed = gen_random_uuid()::text
  where e.id = p_event_id;
end
$$;

-- 自動調整の結果を保存する。それまでの割り当ては、手動のものも含めて置き換える。
-- p_assignments：[{ "child_id": ..., "slot_id": ... }]
create function public.save_auto_schedule(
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

-- 手動で割り当てを変える。複数の変更をまとめて行うため、枠の入れ替えにも使う。
-- p_changes：[{ "child_id": ..., "slot_id": ...（null なら割り当てを外す）, "is_agreed": ... }]
create function public.save_manual_assignments(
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

-- 日程を確定する。対象の園児全員の割り当てが必要。
create function public.confirm_schedule(p_event_id uuid, p_expected_version integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_last_meeting_at timestamptz;
  v_auto_end_at timestamptz;
begin
  perform private.lock_schedule(p_event_id, p_expected_version);
  v_now := clock_timestamp();

  select max(s.starts_at) into v_last_meeting_at
  from public.assignments a
  join public.slots s on s.id = a.slot_id
  where a.event_id = p_event_id;

  if v_last_meeting_at is null or exists (
    select 1
    from public.children c
    left join public.assignments a on a.child_id = c.id
    where c.event_id = p_event_id and not c.is_excluded and a.child_id is null
  ) then
    raise exception 'unassigned_children';
  end if;

  -- 確定した瞬間に自動終了する日程は確定できない。
  v_auto_end_at := private.get_confirmed_auto_end_at(v_last_meeting_at);
  if private.has_reached(v_auto_end_at, v_now) then
    raise exception 'too_late_to_confirm';
  end if;

  update public.events e
  set status = 'confirmed', confirmed_at = v_now, auto_end_at = v_auto_end_at
  where e.id = p_event_id;
end
$$;

-- 案件の行をロックした後に呼ぶ。面談を終了し、すべての個別URLを無効にする。
create function private.mark_event_ended(p_event_id uuid, p_ended_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.events e
  set status = 'ended', ended_at = p_ended_at
  where e.id = p_event_id;
  update public.access_links a
  set revoked_at = p_ended_at
  where a.event_id = p_event_id and a.revoked_at is null;
end
$$;

-- 確定後は面談の終了、受付中・調整中は案件の中止として使う。
create function public.end_event(p_event_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event(p_event_id, array['collecting', 'adjusting', 'confirmed']);
  perform private.mark_event_ended(p_event_id, clock_timestamp());
end
$$;

------------------------------------------------------------------------------
-- 権限：すべて取り消してから、先生（authenticated）にだけ許可する。
------------------------------------------------------------------------------

revoke execute on function
  public.start_adjusting(uuid),
  public.save_auto_schedule(uuid, integer, jsonb, integer),
  public.save_manual_assignments(uuid, integer, jsonb),
  public.confirm_schedule(uuid, integer),
  public.end_event(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.start_adjusting(uuid),
  public.save_auto_schedule(uuid, integer, jsonb, integer),
  public.save_manual_assignments(uuid, integer, jsonb),
  public.confirm_schedule(uuid, integer),
  public.end_event(uuid)
to authenticated;
