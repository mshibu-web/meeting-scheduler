-- 【開発用DB専用】install.sql で設置したものだけを撤去する（docs/test-cleanup.md）
--
-- 面談案件と管理者のアカウントには触れない。設置前や撤去済みでも、安全に実行できる。
-- 消し残しのテスト案件がある場合と、想定外のものが含まれる場合は、何も消さずに中止する。

begin;

do $$
declare
  v_has_test_event boolean := false;
begin
  if current_setting('meeting_scheduler.target_project', true)
    is distinct from 'meeting-scheduler-dev'
  then
    raise exception '中止: 接続先が meeting-scheduler-dev だと確認できません。';
  end if;

  -- 撤去すると消す手段がなくなるため、先に片付けてもらう。
  if to_regclass('test_support.test_admins') is not null then
    execute $sql$
      select exists (
        select 1
        from public.events e
        join test_support.test_admins t on t.user_id = e.owner_id
        where starts_with(e.title, '[TEST:')
      )
    $sql$ into v_has_test_event;
  end if;
  if v_has_test_event then
    raise exception '中止: テスト案件が残っています。';
  end if;
end
$$;

-- cascade は付けない。ほかに使っているものがあれば、失敗してすべて取り消される。
drop function if exists public.delete_test_event(uuid, text);
drop table if exists test_support.test_admins;
drop schema if exists test_support;

commit;
