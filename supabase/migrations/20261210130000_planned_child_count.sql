-- 面談対象の予定人数を保存し、回答の受付開始時に面談枠の不足を防ぐ（docs/design.md 4章・8章）
--
-- 元に戻すSQL：supabase/recovery/revert_planned_child_count.sql

-- 予定人数。追加する前からある案件は、未設定（null）のままになる。
alter table public.events
  add column planned_child_count integer check (planned_child_count between 1 and 100);

-- 変更点：planned_child_count を保存する。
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

-- 変更点：面談枠が、登録した園児の人数（対象外を除く）より少なければ始められない。
create or replace function public.start_collecting(p_event_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_slot_count integer;
  v_child_count integer;
begin
  v_event := private.lock_event(p_event_id, array['preparing']);
  if private.has_reached(v_event.answer_deadline, clock_timestamp()) then
    raise exception 'deadline_passed';
  end if;
  select count(*) into v_slot_count from public.slots s where s.event_id = p_event_id;
  select count(*) into v_child_count
  from public.children c
  where c.event_id = p_event_id and not c.is_excluded;
  if v_slot_count < greatest(v_event.required_choices, v_child_count) then
    raise exception 'not_enough_slots';
  end if;
  update public.events e set status = 'collecting' where e.id = p_event_id;
end
$$;
