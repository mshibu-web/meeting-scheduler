-- 自動終了・個人情報の自動削除（docs/design.md 11章・12章）
--
-- 毎日の定期実行（pg_cron）への登録は、工程9で別途承認を得てから行う。
-- 定期実行が遅れても、期限を過ぎた情報は RLS と各関数の検査により閲覧できない。

-- 期限を過ぎた案件を1件ずつ処理する。失敗した案件は飛ばし、次回の実行でまた対象になる。
create function private.run_daily_maintenance()
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_event public.events;
begin
  for v_event_id in
    select e.id
    from public.events e
    where private.has_reached(e.purge_at, now())
      or (e.status <> 'ended' and private.has_reached(e.auto_end_at, now()))
  loop
    begin
      select e.* into v_event from public.events e where e.id = v_event_id for update;

      -- ロックを待つ間に期限が変わった場合（確定など）に備え、もう一度判定する。
      if private.has_reached(v_event.purge_at, now()) then
        -- 園児・回答・URLなどの関連データも、連鎖してすべて削除される。
        delete from public.events e where e.id = v_event_id;
      elsif v_event.status <> 'ended' and private.has_reached(v_event.auto_end_at, now()) then
        -- 実行した日ではなく、本来の終了時点を記録する（削除の期限を延ばさない）。
        perform private.mark_event_ended(v_event_id, v_event.auto_end_at);
      end if;
    exception when others then
      raise warning 'run_daily_maintenance failed: event_id=%, sqlstate=%', v_event_id, sqlstate;
    end;
  end loop;
end
$$;

-- postgres（pg_cron）だけが実行できる。
revoke execute on all functions in schema private
  from public, anon, authenticated, service_role;
