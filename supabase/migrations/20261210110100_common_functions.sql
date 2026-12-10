-- 先生用のDB関数の共通処理（docs/design.md 5章・9章）
--
-- どの関数も、最初に案件の行をロックして所有者・期限・状態を検査する。
-- エラーは raise exception のコードだけを返し、氏名などの値を含めない。

-- 案件をロックし、操作してよいことを確認して返す。
-- 存在しない・他人の・削除期限を過ぎた案件は、区別せず not_found とする。
create function private.lock_event(p_event_id uuid, p_statuses text[])
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_now timestamptz;
begin
  select e.* into v_event
  from public.events e
  where e.id = p_event_id and e.owner_id = auth.uid()
  for update;

  -- now() は処理を始めた時刻のため、ロック待ちの後の時刻を取り直す。
  v_now := clock_timestamp();
  if v_event.id is null or private.has_reached(v_event.purge_at, v_now) then
    raise exception 'not_found';
  end if;
  if private.get_ended_at(v_event.ended_at, v_event.auto_end_at, v_now) is not null then
    raise exception 'event_ended';
  end if;
  if not v_event.status = any (p_statuses) then
    raise exception 'invalid_status';
  end if;
  return v_event;
end
$$;

-- 園児が属する案件をロックし、案件を返す。
create function private.lock_event_of_child(p_child_id uuid, p_statuses text[])
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.lock_event(
    (select c.event_id from public.children c where c.id = p_child_id),
    p_statuses
  );
  -- ロックを待つ間に削除された場合
  if not exists (select 1 from public.children c where c.id = p_child_id) then
    raise exception 'not_found';
  end if;
  return v_event;
end
$$;

create function private.assert_valid_name(p_name text)
returns void
language plpgsql immutable
set search_path = ''
as $$
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 50 then
    raise exception 'invalid_name';
  end if;
end
$$;

-- 日程に関わる変更を記録し、新しい変更番号を返す。
create function private.bump_schedule_version(p_event_id uuid)
returns integer
language sql
set search_path = ''
as $$
  update public.events e
  set schedule_version = e.schedule_version + 1
  where e.id = p_event_id
  returning e.schedule_version
$$;
