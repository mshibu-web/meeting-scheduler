-- 最初の適用に失敗したときに、作ったものをすべて消して適用前に戻す。
--
-- 実行には事前承認が必要。面談案件が1件でもあれば、何も消さずに中止する。
-- 管理者のアカウント（auth.users）には触れない。途中まで適用された状態でも使える。

begin;

do $$
declare
  v_has_event boolean := false;
begin
  if to_regclass('public.events') is not null then
    execute 'select exists (select 1 from public.events)' into v_has_event;
  end if;
  if v_has_event then
    raise exception '中止: 面談案件のデータがあります。';
  end if;
end
$$;

do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'create_event', 'update_event_settings', 'rename_event', 'extend_answer_deadline',
        'start_collecting', 'delete_event', 'add_children', 'rename_child', 'delete_child',
        'set_child_excluded', 'issue_access_links', 'set_link_distributed', 'start_adjusting',
        'save_auto_schedule', 'save_manual_assignments', 'confirm_schedule', 'end_event',
        'get_survey', 'submit_response'
      )
  loop
    execute format('drop function %s', v_function);
  end loop;
end
$$;

-- private の関数には、テーブルの型を使うもの・テーブルから使われるものがあるため、まとめて消す。
drop schema if exists private cascade;
drop table if exists
  public.adjustment_runs, public.assignments, public.response_choices, public.responses,
  public.access_links, public.children, public.slots, public.event_breaks,
  public.event_days, public.events;

commit;
