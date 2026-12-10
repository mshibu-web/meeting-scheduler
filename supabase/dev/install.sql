-- 【開発用DB専用】テスト案件だけを削除する関数を設置する（docs/test-cleanup.md）
--
-- マイグレーションではない。公開用のDBに適用されないよう、supabase/migrations/ には置かない。
-- 実行は scripts/dev-cleanup.mjs から行う（接続先の確認が済んでいないと、ここで中止する）。

begin;

do $$
begin
  if current_setting('meeting_scheduler.target_project', true)
    is distinct from 'meeting-scheduler-dev'
  then
    raise exception '中止: 接続先が meeting-scheduler-dev だと確認できません。';
  end if;
end
$$;

-- APIに公開されない領域に、テスト用アカウントを登録する。
create schema test_support;
revoke all on schema test_support from public, anon, authenticated, service_role;

create table test_support.test_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table test_support.test_admins enable row level security;
revoke all on test_support.test_admins from public, anon, authenticated, service_role;

insert into test_support.test_admins (user_id)
select u.id
from auth.users u
where u.email in ('test-admin-a@example.com', 'test-admin-b@example.com');

do $$
begin
  if (select count(*) from test_support.test_admins) <> 2 then
    raise exception '中止: テスト用アカウントが2つだと確認できません。';
  end if;
end
$$;

-- テスト案件を1件だけ削除する。状態は問わない。
-- 条件を1つでも満たさなければ削除せず、理由を区別せずに not_found とする。
create function public.delete_test_event(p_event_id uuid, p_mark text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.events e
  where e.id = p_event_id
    -- 操作者が、登録済みのテスト用アカウント
    and exists (
      select 1 from test_support.test_admins t where t.user_id = auth.uid()
    )
    -- 案件の所有者が、操作者本人
    and e.owner_id = auth.uid()
    -- 案件名が、正しい形式の印で始まる
    and p_mark ~ '^\[TEST:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\]$'
    and starts_with(e.title, p_mark);
  if not found then
    raise exception 'not_found';
  end if;
end
$$;

revoke execute on function public.delete_test_event(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.delete_test_event(uuid, text) to authenticated;

commit;
