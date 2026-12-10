-- 先生用のDB関数：面談案件（docs/design.md 5章）

-- 面談枠が、実施日・除外時間・面談時間・準備時間の設定どおりかを調べる。
create function private.has_invalid_slot(p_event public.events)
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

-- 実施日・除外時間・面談枠を、設定の内容に置き換える（準備中のみ。回答はまだない）。
create function private.replace_days_and_slots(p_event_id uuid, p_settings jsonb)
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

-- 面談案件の設定を保存する。案件がなければ作る。
-- 面談枠はアプリ側（src/domain/slots/）で作り、ここでは設定と矛盾しないことを検査する。
create function private.save_event_settings(p_event_id uuid, p_settings jsonb)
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

create function public.create_event(p_settings jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event_id uuid := gen_random_uuid();
begin
  if auth.uid() is null then
    raise exception 'not_found';
  end if;
  perform private.save_event_settings(v_event_id, p_settings);
  return v_event_id;
end
$$;

-- 設定の変更は準備中に限る。
create function public.update_event_settings(p_event_id uuid, p_settings jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event(p_event_id, array['preparing']);
  perform private.save_event_settings(p_event_id, p_settings);
end
$$;

-- 誤字の修正。受付開始後もできる。
create function public.rename_event(p_event_id uuid, p_title text, p_class_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event(
    p_event_id, array['preparing', 'collecting', 'adjusting', 'confirmed']
  );
  if p_title is null or char_length(btrim(p_title)) not between 1 and 100 then
    raise exception 'invalid_name';
  end if;
  perform private.assert_valid_name(p_class_name);
  update public.events e set title = p_title, class_name = p_class_name where e.id = p_event_id;
end
$$;

-- 締切の延長。調整を始めた後は延長できない（回答が変わると調整結果と食い違うため）。
create function public.extend_answer_deadline(p_event_id uuid, p_deadline timestamptz)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.lock_event(p_event_id, array['collecting']);
  if p_deadline is null
    or extract(epoch from p_deadline) % 300 <> 0
    or p_deadline <= v_event.answer_deadline
    or private.has_reached(p_deadline, clock_timestamp())
  then
    raise exception 'invalid_deadline';
  end if;
  if p_deadline >= (select min(s.starts_at) from public.slots s where s.event_id = p_event_id) then
    raise exception 'deadline_not_before_first_slot';
  end if;
  update public.events e set answer_deadline = p_deadline where e.id = p_event_id;
end
$$;

-- 回答の受付を始める。以後、面談枠と回答条件は変更できない。
create function public.start_collecting(p_event_id uuid)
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

-- 準備中の案件を削除する。
create function public.delete_event(p_event_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event(p_event_id, array['preparing']);
  delete from public.events e where e.id = p_event_id;
end
$$;

-- 権限：すべて取り消してから、先生（authenticated）にだけ許可する。
revoke execute on function
  public.create_event(jsonb),
  public.update_event_settings(uuid, jsonb),
  public.rename_event(uuid, text, text),
  public.extend_answer_deadline(uuid, timestamptz),
  public.start_collecting(uuid),
  public.delete_event(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.create_event(jsonb),
  public.update_event_settings(uuid, jsonb),
  public.rename_event(uuid, text, text),
  public.extend_answer_deadline(uuid, timestamptz),
  public.start_collecting(uuid),
  public.delete_event(uuid)
to authenticated;
