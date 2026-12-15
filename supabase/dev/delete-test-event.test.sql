-- テスト案件を削除する関数のテスト（docs/test-cleanup.md）
--
-- install.sql を適用した後に実行する。架空のデータだけを使い、最後に必ず取り消す。
-- 既存の案件には触れず、変わっていないことも確認する。

begin;

-- トランザクションの中でなければ、この値は次の文までに消える。
select set_config('meeting_scheduler.in_transaction', 'on', true);

do $$
begin
  if current_setting('meeting_scheduler.in_transaction', true) is distinct from 'on' then
    raise exception '中止: 取り消しできる状態ではありません。';
  end if;
  if current_setting('meeting_scheduler.test_environment', true) is distinct from 'on' then
    raise exception '中止: テスト専用の環境だと確認できません。';
  end if;
end
$$;

------------------------------------------------------------------------------
-- 道具
------------------------------------------------------------------------------

create function pg_temp.expect(p_label text, p_actual text, p_expected text)
returns void language plpgsql as $$
begin
  if p_actual is distinct from p_expected then
    raise exception '%: 実際=% / 期待=%', p_label, p_actual, p_expected;
  end if;
end
$$;

-- 指定したロール・利用者としてSQLを実行し、起きたエラーを返す。成功したら 'ok'
create function pg_temp.error_as(p_role text, p_user_id uuid, p_sql text)
returns text language plpgsql as $$
declare
  v_result text := 'ok';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id)::text, true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
  exception
    when insufficient_privilege then v_result := 'permission_denied';
    when others then v_result := sqlerrm;
  end;
  reset role;
  return v_result;
end
$$;

-- 指定した案件を除く、全案件の内容の要約。変更や削除があれば値が変わる。
create function pg_temp.fingerprint(p_except uuid) returns text language sql as $$
  select md5(coalesce(string_agg(e::text, '|' order by e.id), ''))
  from public.events e
  where e.id is distinct from p_except
$$;

create function pg_temp.create_event(p_owner uuid, p_title text)
returns uuid language plpgsql as $$
declare
  v_id uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_owner)::text, true);
  v_id := public.create_event(jsonb_build_object(
    'title', p_title, 'class_name', 'テスト組',
    'answer_deadline', '2099-01-12T17:00:00+09:00',
    'meeting_minutes', 15, 'buffer_minutes', 5, 'choice_window_minutes', 30,
    'max_choices', 1, 'required_choices', 1,
    'days', '[{"date":"2099-01-19","start_time":"14:00","end_time":"15:00",
               "breaks":[{"start_time":"14:30","end_time":"15:00"}]}]'::jsonb,
    'windows', '[{"starts_at":"2099-01-19T14:00:00+09:00","ends_at":"2099-01-19T14:30:00+09:00",
      "slots":[{"starts_at":"2099-01-19T14:00:00+09:00","ends_at":"2099-01-19T14:15:00+09:00"}]}]'::jsonb
  ));
  return v_id;
end
$$;

-- 名簿・個別URL・回答・割り当てまで入った、確定済みの案件を作る。
create function pg_temp.create_confirmed_event(p_owner uuid, p_title text)
returns uuid language plpgsql as $$
declare
  v_event uuid := pg_temp.create_event(p_owner, p_title);
  v_child uuid;
  v_slot uuid;
  v_window uuid;
  v_hash text := encode(sha256(convert_to(v_event::text, 'UTF8')), 'hex');
begin
  perform public.add_children(v_event, array['テスト園児01']);
  select c.id into v_child from public.children c where c.event_id = v_event;
  select s.id, s.window_id into v_slot, v_window from public.slots s where s.event_id = v_event;
  perform public.issue_access_links(v_event, jsonb_build_array(
    jsonb_build_object('child_id', v_child, 'token_hash', v_hash)));
  perform public.start_collecting(v_event);
  perform public.submit_response(v_hash, array[v_window]);
  update public.events e set answer_deadline = '2020-01-01T00:00:00Z' where e.id = v_event;
  perform public.start_adjusting(v_event);
  perform public.save_auto_schedule(
    v_event, (select e.schedule_version from public.events e where e.id = v_event),
    jsonb_build_array(jsonb_build_object('child_id', v_child, 'slot_id', v_slot)), 3);
  perform public.confirm_schedule(
    v_event, (select e.schedule_version from public.events e where e.id = v_event));
  return v_event;
end
$$;

-- 案件に属するデータがある、テーブルの数
create function pg_temp.count_tables_with(p_event_id uuid)
returns integer language plpgsql as $$
declare
  v_table text;
  v_exists boolean;
  v_count integer := 0;
begin
  for v_table in
    select c.table_name
    from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'event_id'
  loop
    execute format('select exists (select 1 from public.%I where event_id = $1)', v_table)
      into v_exists using p_event_id;
    v_count := v_count + v_exists::integer;
  end loop;
  return v_count;
end
$$;

------------------------------------------------------------------------------
-- 1. 登録用テーブルは、一般の利用者が閲覧・変更できない
------------------------------------------------------------------------------

select pg_temp.expect('test_support は使えない ' || role || ' ' || privilege,
  has_schema_privilege(role, 'test_support', privilege)::text, 'false')
from unnest(array['anon', 'authenticated', 'service_role']) as role,
  unnest(array['USAGE', 'CREATE']) as privilege;

select pg_temp.expect('test_admins の ' || privilege || ' ' || role,
  has_table_privilege(role, 'test_support.test_admins', privilege)::text, 'false')
from unnest(array['anon', 'authenticated', 'service_role']) as role,
  unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) as privilege;

select pg_temp.expect('test_admins のRLS', c.relrowsecurity::text, 'true')
from pg_class c
where c.oid = 'test_support.test_admins'::regclass;

select pg_temp.expect('test_admins のポリシーはない', count(*)::text, '0')
from pg_policies p
where p.schemaname = 'test_support';

select pg_temp.expect('関数の search_path', p.proconfig[1], 'search_path=""')
from pg_proc p
where p.oid = 'public.delete_test_event(uuid, text)'::regprocedure;

------------------------------------------------------------------------------
-- 2. 削除できる条件・できない条件
------------------------------------------------------------------------------

do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-0000000000a1'; -- テスト用の管理者A
  b constant uuid := '00000000-0000-4000-8000-0000000000b1'; -- テスト用の管理者B
  c constant uuid := '00000000-0000-4000-8000-0000000000c1'; -- 通常の管理者
  v_mark constant text := '[TEST:00000000-0000-4000-8000-000000000001]';
  v_other_mark constant text := '[TEST:00000000-0000-4000-8000-000000000002]';
  v_a uuid;          -- Aの、印がある案件
  v_a_unmarked uuid; -- Aの、印がない案件
  v_a_middle uuid;   -- Aの、印が先頭にない案件
  v_b uuid;          -- Bの、印がある案件
  v_c uuid;          -- 通常の管理者の、印がある案件
  v_before text;
  v_label text;
  v_role text;
  v_user uuid;
  v_event uuid;
  v_given_mark text;
  v_expected text;
  v_status text;
  v_sql text;
begin
  insert into auth.users (id) values (a), (b), (c);
  insert into test_support.test_admins (user_id) values (a), (b);

  v_a := pg_temp.create_confirmed_event(a, v_mark || ' 面談');
  v_a_unmarked := pg_temp.create_event(a, '個人面談');
  v_a_middle := pg_temp.create_event(a, '個人面談 ' || v_mark);
  v_b := pg_temp.create_event(b, v_mark || ' 面談');
  v_c := pg_temp.create_confirmed_event(c, v_mark || ' 面談');

  -- 登録用テーブルを、実際に読み書きしようとしても拒否される。
  foreach v_user in array array[a, c] loop
    foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
      foreach v_sql in array array[
        'select * from test_support.test_admins',
        format('insert into test_support.test_admins values (%L)', c),
        format('update test_support.test_admins set user_id = %L', c),
        'delete from test_support.test_admins',
        'truncate test_support.test_admins',
        'drop table test_support.test_admins',
        'alter table test_support.test_admins disable row level security'
      ] loop
        perform pg_temp.expect(v_role || ' ' || v_sql,
          pg_temp.error_as(v_role, v_user, v_sql), 'permission_denied');
      end loop;
    end loop;
  end loop;

  -- 条件を1つでも満たさなければ拒否され、どの案件も変わらない。
  v_before := pg_temp.fingerprint(null);
  for v_label, v_role, v_user, v_event, v_given_mark, v_expected in
    values
      ('未ログイン', 'anon', null::uuid, v_a, v_mark, 'permission_denied'),
      ('未ログイン（IDを騙る）', 'anon', a, v_a, v_mark, 'permission_denied'),
      ('保護者用の権限', 'service_role', null, v_a, v_mark, 'permission_denied'),
      ('利用者が不明', 'authenticated', null, v_a, v_mark, 'not_found'),
      ('通常の管理者が、自分の案件', 'authenticated', c, v_c, v_mark, 'not_found'),
      ('通常の管理者が、テスト案件', 'authenticated', c, v_a, v_mark, 'not_found'),
      ('Aが、通常の管理者の案件', 'authenticated', a, v_c, v_mark, 'not_found'),
      ('Aが、Bの案件', 'authenticated', a, v_b, v_mark, 'not_found'),
      ('Bが、Aの案件', 'authenticated', b, v_a, v_mark, 'not_found'),
      ('印がない案件', 'authenticated', a, v_a_unmarked, v_mark, 'not_found'),
      ('印が先頭にない案件', 'authenticated', a, v_a_middle, v_mark, 'not_found'),
      ('別の実行の印', 'authenticated', a, v_a, v_other_mark, 'not_found'),
      ('印が空', 'authenticated', a, v_a_unmarked, '', 'not_found'),
      ('印が null', 'authenticated', a, v_a, null, 'not_found'),
      ('印の代わりに案件名', 'authenticated', a, v_a_unmarked, '個人面談', 'not_found'),
      ('印の途中まで', 'authenticated', a, v_a, '[TEST:', 'not_found'),
      ('印の後ろに余分な文字', 'authenticated', a, v_a, v_mark || ' 面談', 'not_found'),
      ('印の後ろに改行', 'authenticated', a, v_a, v_mark || chr(10), 'not_found'),
      ('ワイルドカード', 'authenticated', a, v_a, '%', 'not_found'),
      ('印の中にワイルドカード', 'authenticated', a, v_a, '[TEST:%]', 'not_found'),
      ('案件IDが null', 'authenticated', a, null, v_mark, 'not_found'),
      ('存在しない案件', 'authenticated', a, a, v_mark, 'not_found')
  loop
    perform pg_temp.expect(v_label, pg_temp.error_as(v_role, v_user, format(
      'select public.delete_test_event(%L, %L)', v_event, v_given_mark)), v_expected);
    perform pg_temp.expect(v_label || '：変化なし', pg_temp.fingerprint(null), v_before);
  end loop;
  perform pg_temp.expect('案件IDの形式が違う', pg_temp.error_as('authenticated', a, format(
    'select public.delete_test_event(%L, %L)', 'x'' or true --', v_mark)),
    'invalid input syntax for type uuid: "x'' or true --"');

  -- 登録を外すと、すぐに削除できなくなる。
  delete from test_support.test_admins t where t.user_id = a;
  perform pg_temp.expect('登録を外したA', pg_temp.error_as('authenticated', a, format(
    'select public.delete_test_event(%L, %L)', v_a, v_mark)), 'not_found');
  perform pg_temp.expect('登録を外したA：変化なし', pg_temp.fingerprint(null), v_before);
  insert into test_support.test_admins (user_id) values (a);

  -- 本来の削除ルールは変わらない：受付開始後は delete_event で消せない。
  perform pg_temp.expect('本来の削除', pg_temp.error_as('authenticated', a,
    format('select public.delete_event(%L)', v_a)), 'invalid_status');
  perform pg_temp.expect('直接の削除', pg_temp.error_as('authenticated', a,
    format('delete from public.events where id = %L', v_a)), 'permission_denied');

  -- すべて満たすと、その案件と関連データだけが消える。
  perform pg_temp.expect('削除前の関連データ', pg_temp.count_tables_with(v_a)::text, '10');
  v_before := pg_temp.fingerprint(v_a);
  perform pg_temp.expect('確定済みの案件の削除', pg_temp.error_as('authenticated', a, format(
    'select public.delete_test_event(%L, %L)', v_a, v_mark)), 'ok');
  perform pg_temp.expect('案件が消える', (select count(*)::text from public.events e where e.id = v_a), '0');
  perform pg_temp.expect('関連データも消える', pg_temp.count_tables_with(v_a)::text, '0');
  perform pg_temp.expect('ほかの案件は変わらない', pg_temp.fingerprint(null), v_before);
  perform pg_temp.expect('ほかの関連データは残る', pg_temp.count_tables_with(v_c)::text, '10');
  perform pg_temp.expect('2回目', pg_temp.error_as('authenticated', a, format(
    'select public.delete_test_event(%L, %L)', v_a, v_mark)), 'not_found');

  -- どの状態でも削除できる。
  foreach v_status in array array['preparing', 'collecting', 'adjusting', 'ended'] loop
    v_event := pg_temp.create_event(b, v_mark);
    update public.events e
    set status = v_status, lottery_seed = 'test',
      ended_at = case when v_status = 'ended' then now() end
    where e.id = v_event;
    perform pg_temp.expect('削除 ' || v_status, pg_temp.error_as('authenticated', b, format(
      'select public.delete_test_event(%L, %L)', v_event, v_mark)), 'ok');
  end loop;
  perform pg_temp.expect('最後まで、ほかの案件は変わらない', pg_temp.fingerprint(null), v_before);
end
$test$;

rollback;
