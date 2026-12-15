-- 終了・中止した案件を、自動削除（終了から30日後）を待たずに管理者が削除する（F12、docs/design.md 11章）。
--
-- 準備中の案件を削除する delete_event とは分ける。回答などの個人情報を含む案件が、
-- 同じ入口から誤って削除されないようにするため。
-- 元に戻すには supabase/recovery/revert_delete_ended_event.sql を使う。

-- 終了した案件をロックし、操作してよいことを確認する（lock_event の、終了後の操作のための版）。
-- 存在しない・他人の・削除期限を過ぎた案件は、区別せず not_found とする。
create function private.lock_ended_event(p_event_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_now timestamptz;
begin
  -- 自動削除と同時に実行されたときは、ここで待つ。先に削除されていれば、行がないため not_found になる。
  select e.* into v_event
  from public.events e
  where e.id = p_event_id and e.owner_id = auth.uid()
  for update;

  -- now() は処理を始めた時刻のため、ロック待ちの後の時刻を取り直す。
  v_now := clock_timestamp();
  if v_event.id is null or private.has_reached(v_event.purge_at, v_now) then
    raise exception 'not_found';
  end if;
  -- 自動終了の期限を過ぎていれば、定期実行の前でも終了した案件として扱う。
  if private.get_ended_at(v_event.ended_at, v_event.auto_end_at, v_now) is null then
    raise exception 'invalid_status';
  end if;
end
$$;

-- 園児・回答・割り当て・URLなどの関連データも、連鎖してすべて削除される。復元はできない。
create function public.delete_ended_event(p_event_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_ended_event(p_event_id);
  delete from public.events e where e.id = p_event_id;
end
$$;

-- 権限：すべて取り消してから、管理者（authenticated）にだけ許可する。
revoke execute on function private.lock_ended_event(uuid), public.delete_ended_event(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.delete_ended_event(uuid) to authenticated;
