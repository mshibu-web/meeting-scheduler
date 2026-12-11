-- 20261210130000_planned_child_count.sql を元に戻す。
--
-- 実行には事前承認が必要。入力済みの予定人数は失われるが、案件などのほかのデータは残る。
-- 先に、予定人数を使うアプリの変更を元に戻しておく。

begin;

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
    id, owner_id, title, class_name, answer_deadline,
    meeting_minutes, buffer_minutes, max_choices, required_choices, auto_end_at
  )
  values (
    p_event_id,
    auth.uid(),
    p_settings ->> 'title',
    p_settings ->> 'class_name',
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

create or replace function public.start_collecting(p_event_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.lock_event(p_event_id, array['preparing']);
  if private.has_reached(v_event.answer_deadline, clock_timestamp()) then
    raise exception 'deadline_passed';
  end if;
  if (select count(*) from public.slots s where s.event_id = p_event_id)
    < v_event.required_choices
  then
    raise exception 'not_enough_slots';
  end if;
  update public.events e set status = 'collecting' where e.id = p_event_id;
end
$$;

alter table public.events drop column planned_child_count;

-- 適用の記録も消し、もう一度適用できるようにする。
do $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    execute $sql$
      delete from supabase_migrations.schema_migrations where version = '20261210130000'
    $sql$;
  end if;
end
$$;

commit;
