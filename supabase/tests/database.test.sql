-- 権限・状態遷移・期限・自動削除のテスト（docs/design.md 13章）
--
-- 架空のデータだけを使い、最後に必ず取り消すため、データは残らない。
-- 失敗すると「テスト名: 実際の値 / 期待する値」のエラーで止まる。
--
-- 安全策：次のすべてを確認できなければ、何もせずに中止する。
--   1. 取り消しできる状態（トランザクション）の中で動いている。
--   2. 実行する人が、テスト専用の環境だと宣言している。
--      set meeting_scheduler.test_environment = 'on';
--   3. テスト用以外の面談案件がない。

begin;

-- トランザクションの中でなければ、この値は次の文までに消える。
select set_config('meeting_scheduler.in_transaction', 'on', true);

create function pg_temp.assert_safe_to_test() returns void language plpgsql as $$
begin
  if current_setting('meeting_scheduler.in_transaction', true) is distinct from 'on' then
    raise exception '中止: 取り消しできる状態ではありません。';
  end if;
  if current_setting('meeting_scheduler.test_environment', true) is distinct from 'on' then
    raise exception '中止: テスト専用の環境だと確認できません。';
  end if;
  if exists (
    select 1 from public.events e
    where e.owner_id not in (
      '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1'
    )
  ) then
    raise exception '中止: テスト用以外の面談案件があります。';
  end if;
end
$$;

select pg_temp.assert_safe_to_test();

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

-- 指定したロール・利用者としてSQLを実行し、結果（1つの値）を返す。
create function pg_temp.run_as(p_role text, p_user_id uuid, p_sql text)
returns text language plpgsql as $$
declare
  v_result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id)::text, true);
  execute format('set local role %I', p_role);
  execute p_sql into v_result;
  reset role;
  return v_result;
end
$$;

-- 同じく実行し、起きたエラーを返す。成功したら 'ok'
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

-- 園児ごとのテスト用トークンのハッシュ
create function pg_temp.hash_of(p_name text) returns text language sql as $$
  select encode(sha256(convert_to(p_name, 'UTF8')), 'hex')
$$;

-- 面談枠を、2099年1月18日 14:00〜15:30 の30分単位の希望時間帯に分ける（案件の作成に渡す形）。
create function pg_temp.windows_of(p_slots jsonb) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'starts_at', w.starts_at,
    'ends_at', least(w.starts_at + interval '30 minutes', timestamptz '2099-01-18T15:30:00+09:00'),
    'slots', w.slots) order by w.starts_at), '[]')
  from (
    select
      timestamptz '2099-01-18T14:00:00+09:00' + floor(extract(epoch from
        s.starts_at - timestamptz '2099-01-18T14:00:00+09:00') / 1800) * interval '30 minutes' as starts_at,
      jsonb_agg(jsonb_build_object('starts_at', s.starts_at, 'ends_at', s.ends_at) order by s.starts_at) as slots
    from jsonb_to_recordset(p_slots) as s (starts_at timestamptz, ends_at timestamptz)
    group by 1
  ) w
$$;

------------------------------------------------------------------------------
-- 1. 権限（全テーブル × 全ロール、全関数 × 全ロール）
------------------------------------------------------------------------------

do $$
declare
  v_table record;
  v_role text;
  v_privilege text;
begin
  for v_table in
    select c.oid, c.relname, c.relrowsecurity
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
  loop
    perform pg_temp.expect('RLSが有効 ' || v_table.relname, v_table.relrowsecurity::text, 'true');

    foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
      foreach v_privilege in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'] loop
        perform pg_temp.expect(
          format('%s の %s（%s）', v_table.relname, v_privilege, v_role),
          has_table_privilege(v_role, v_table.oid, v_privilege)::text,
          (v_role = 'authenticated' and v_privilege = 'SELECT'
            and v_table.relname <> 'access_links')::text
        );
      end loop;
    end loop;
  end loop;
end
$$;

select pg_temp.expect(
  'token_hash は管理者も読めない',
  has_column_privilege('authenticated', 'public.access_links', 'token_hash', 'SELECT')::text,
  'false'
);

-- ロールごとに実行できる関数の一覧
select pg_temp.expect(
  '実行できる関数 ' || roles.role,
  (
    select string_agg(p.proname, ' ' order by p.proname)
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege(roles.role, p.oid, 'EXECUTE')
  ),
  roles.functions
)
from (
  values
    ('anon', null),
    (
      'authenticated',
      'add_children confirm_schedule create_event delete_child delete_ended_event delete_event end_event'
      || ' extend_answer_deadline issue_access_links rename_child rename_event'
      || ' save_auto_schedule save_manual_assignments set_child_excluded set_guide_template'
      || ' set_link_distributed start_adjusting start_collecting update_event_settings'
    ),
    ('service_role', 'get_survey submit_response')
) as roles (role, functions);

select pg_temp.expect(
  'private は使えない ' || role, has_schema_privilege(role, 'private', 'USAGE')::text, 'false'
)
from unnest(array['anon', 'authenticated', 'service_role']) as role;

-- 管理者権限で動く関数は、すべて search_path が空に固定されている。
select pg_temp.expect('search_path の固定 ' || p.proname, p.proconfig[1], 'search_path=""')
from pg_proc p
where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and p.prorettype <> 'event_trigger'::regtype;

-- 管理者が実行できる関数は、必ず案件をロックして所有者を確認する。
-- 新しい案件を作る create_event だけは、ログイン中かを確認する。
select pg_temp.expect(
  '所有者の確認 ' || p.proname,
  (p.prosrc like case
    when p.proname = 'create_event' then '%auth.uid() is null%'
    else '%private.lock\_%'
  end)::text,
  'true'
)
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and has_function_privilege('authenticated', p.oid, 'EXECUTE');

-- 新しいテーブルのRLSは、自動で有効になる（Supabaseの ensure_rls）。
create table public.rls_auto_enable_check (id integer);
select pg_temp.expect('RLSの自動有効化', c.relrowsecurity::text, 'true')
from pg_class c
where c.oid = 'public.rls_auto_enable_check'::regclass;
drop table public.rls_auto_enable_check;

------------------------------------------------------------------------------
-- 2. 案件の作成から終了まで
------------------------------------------------------------------------------

do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-0000000000a1'; -- 管理者A（施設A）
  b constant uuid := '00000000-0000-4000-8000-0000000000b1'; -- 管理者B（別の施設）
  v_settings jsonb := jsonb_build_object(
    'title', 'テスト面談', 'class_name', 'テスト組',
    'answer_deadline', '2099-01-12T17:00:00+09:00',
    'meeting_minutes', 15, 'buffer_minutes', 5, 'choice_window_minutes', 30,
    'max_choices', 2, 'required_choices', 1,
    'days', '[{"date":"2099-01-18","start_time":"14:00","end_time":"15:30","breaks":[{"start_time":"15:25","end_time":"15:30"}]}]'::jsonb,
    -- 30分単位の希望時間帯（14:00・14:30・15:00）に、面談枠が1つずつ収まる。
    'windows', pg_temp.windows_of('[
      {"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"},
      {"starts_at":"2099-01-18T14:30:00+09:00","ends_at":"2099-01-18T14:45:00+09:00"},
      {"starts_at":"2099-01-18T15:00:00+09:00","ends_at":"2099-01-18T15:15:00+09:00"}
    ]')
  );
  v_event uuid;
  v_other uuid;       -- 管理者Bの案件
  v_other_slot uuid;
  v_other_window uuid;
  v_c uuid[];         -- 園児
  v_s uuid[];         -- 枠
  v_w uuid[];         -- 希望時間帯（枠と同じ順。1つの時間帯に枠が1つ）
  v_version integer;
  v_seed text;
  v_sql text;
  v_expected text;
  v_table text;
  v_class_event uuid; -- 管理者Aの、別のクラスの案件
  v_survey jsonb;
begin
  insert into auth.users (id) values (a), (b);

  -- 作成
  v_event := pg_temp.run_as('authenticated', a, format('select public.create_event(%L)', v_settings));
  v_other := pg_temp.run_as('authenticated', b, format('select public.create_event(%L)', v_settings));
  select array_agg(s.id order by s.starts_at) into v_s from public.slots s where s.event_id = v_event;
  select s.id into v_other_slot from public.slots s where s.event_id = v_other limit 1;
  select array_agg(w.id order by w.starts_at) into v_w from public.choice_windows w where w.event_id = v_event;
  select w.id into v_other_window from public.choice_windows w where w.event_id = v_other limit 1;
  perform pg_temp.expect('枠の数', cardinality(v_s)::text, '3');
  perform pg_temp.expect('希望時間帯の数', cardinality(v_w)::text, '3');
  perform pg_temp.expect('枠は属する時間帯の中', (
    select bool_and(s.starts_at >= w.starts_at and s.ends_at <= w.ends_at)::text
    from public.slots s join public.choice_windows w on w.id = s.window_id where s.event_id = v_event), 'true');
  perform pg_temp.expect('放置時の自動終了',
    (select (e.auto_end_at = '2099-02-17T00:00:00+09:00')::text from public.events e where e.id = v_event), 'true');

  -- 設定と矛盾する枠は保存できない（長さ・希望時間帯の区切りをまたぐ・準備時間の不足・重なり・過去の日付）
  foreach v_sql in array array[
    '[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:20:00+09:00"}]',
    '[{"starts_at":"2099-01-18T14:50:00+09:00","ends_at":"2099-01-18T15:05:00+09:00"}]',
    '[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"},
      {"starts_at":"2099-01-18T14:15:00+09:00","ends_at":"2099-01-18T14:30:00+09:00"}]',
    '[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"},
      {"starts_at":"2099-01-18T14:10:00+09:00","ends_at":"2099-01-18T14:25:00+09:00"}]',
    '[{"starts_at":"2020-01-18T14:00:00+09:00","ends_at":"2020-01-18T14:15:00+09:00"}]'
  ] loop
    perform pg_temp.expect('矛盾する枠 ' || v_sql,
      pg_temp.error_as('authenticated', a, format('select public.create_event(%L)',
        v_settings || jsonb_build_object('windows', pg_temp.windows_of(v_sql::jsonb)))),
      'invalid_settings');
  end loop;

  -- 希望時間帯は、実施日の開始時刻からの区切りにあり、面談枠が1つ以上あり、単位は30分・60分で
  -- 面談時間以上。区切りに合わない・終わりが違う・枠がない時間帯は保存できない。
  foreach v_sql in array array[
    '[{"starts_at":"2099-01-18T14:10:00+09:00","ends_at":"2099-01-18T14:40:00+09:00",
       "slots":[{"starts_at":"2099-01-18T14:10:00+09:00","ends_at":"2099-01-18T14:25:00+09:00"}]}]',
    '[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:45:00+09:00",
       "slots":[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"}]}]',
    '[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:30:00+09:00",
       "slots":[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"}]},
      {"starts_at":"2099-01-18T14:30:00+09:00","ends_at":"2099-01-18T15:00:00+09:00","slots":[]}]'
  ] loop
    perform pg_temp.expect('矛盾する時間帯 ' || v_sql,
      pg_temp.error_as('authenticated', a, format('select public.create_event(%L)',
        v_settings || jsonb_build_object('windows', v_sql::jsonb))),
      'invalid_settings');
  end loop;
  foreach v_sql in array array[
    '{"choice_window_minutes": 45}', '{"choice_window_minutes": null}',
    '{"meeting_minutes": 45, "buffer_minutes": 0, "windows": []}'
  ] loop
    perform pg_temp.expect('希望時間帯の単位 ' || v_sql, pg_temp.error_as('authenticated', a,
      format('select public.create_event(%L)', v_settings || v_sql::jsonb)), 'invalid_settings');
  end loop;
  perform pg_temp.expect('必須の希望数が時間帯の数より多い', pg_temp.error_as('authenticated', a,
    format('select public.create_event(%L)', v_settings || '{"max_choices": 5, "required_choices": 4}')),
    'not_enough_windows');
  perform pg_temp.expect('必須の希望数と時間帯の数が同じ', pg_temp.error_as('authenticated', a,
    format('select public.create_event(%L)', v_settings || '{"max_choices": 5, "required_choices": 3}')), 'ok');
  -- 60分単位なら、14:00〜15:00 に3枠、端数の 15:00〜15:30 に1枠が収まる。
  perform pg_temp.expect('60分単位', pg_temp.error_as('authenticated', a, format('select public.create_event(%L)',
    v_settings || '{"choice_window_minutes": 60, "windows": [
      {"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T15:00:00+09:00","slots":[
        {"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"},
        {"starts_at":"2099-01-18T14:20:00+09:00","ends_at":"2099-01-18T14:35:00+09:00"},
        {"starts_at":"2099-01-18T14:40:00+09:00","ends_at":"2099-01-18T14:55:00+09:00"}]},
      {"starts_at":"2099-01-18T15:00:00+09:00","ends_at":"2099-01-18T15:30:00+09:00","slots":[
        {"starts_at":"2099-01-18T15:00:00+09:00","ends_at":"2099-01-18T15:15:00+09:00"}]}
    ]}')), 'ok');

  -- 準備時間0分なら、すき間なく並ぶ枠を保存できる。
  perform pg_temp.expect('準備時間0分', pg_temp.error_as('authenticated', a, format('select public.create_event(%L)',
    v_settings || jsonb_build_object('buffer_minutes', 0, 'windows', pg_temp.windows_of('[
      {"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"},
      {"starts_at":"2099-01-18T14:15:00+09:00","ends_at":"2099-01-18T14:30:00+09:00"}
    ]')))), 'ok');

  -- 名簿
  perform pg_temp.run_as('authenticated', a, format(
    'select public.add_children(%L, array[''テスト園児01'', ''テスト園児02'', ''テスト園児03''])', v_event));
  select array_agg(c.id order by c.name) into v_c from public.children c where c.event_id = v_event;
  perform pg_temp.expect('名簿は渡した順に番号が付く', (
    select string_agg(c.name, ',' order by c.registration_order)
    from public.children c where c.event_id = v_event), 'テスト園児01,テスト園児02,テスト園児03');
  perform pg_temp.expect('空の氏名', pg_temp.error_as('authenticated', a,
    format('select public.add_children(%L, array['' ''])', v_event)), 'invalid_name');

  -- 1つのアカウントで、別のクラスの案件も管理できる（時間帯が同じでもよい）。
  v_class_event := pg_temp.run_as('authenticated', a, format('select public.create_event(%L)',
    v_settings || '{"class_name": "テスト別組"}'));
  perform pg_temp.run_as('authenticated', a, format(
    'select public.add_children(%L, array[''テスト園児01''])', v_class_event));
  perform pg_temp.expect('別のクラスの案件も見える', pg_temp.run_as('authenticated', a, format(
    'select count(*) from public.events where id in (%L, %L)', v_event, v_class_event)), '2');
  perform pg_temp.expect('名簿はクラスごとに別', pg_temp.run_as('authenticated', a, format(
    'select (select count(*) from public.children where event_id = %L) * 10'
    || ' + (select count(*) from public.children where event_id = %L)', v_event, v_class_event)), '31');

  -- 入力値の検証：空・長すぎる・形式の誤り・他の案件のデータを拒否する。
  for v_sql, v_expected in
    values
      ('select public.create_event(null)', 'invalid_settings'),
      ('select public.create_event(''[]'')', 'invalid_settings'),
      (format('select public.update_event_settings(%L, null)', v_event), 'invalid_settings'),
      (format('select public.update_event_settings(%L, %L)', v_event, v_settings || '{"days": 1}'), 'invalid_settings'),
      (format('select public.update_event_settings(%L, %L)', v_event, v_settings || '{"max_choices": 6}'), 'invalid_settings'),
      (format('select public.update_event_settings(%L, %L)', v_event, v_settings || '{"required_choices": 3}'), 'invalid_settings'),
      (format('select public.update_event_settings(%L, %L)', v_event, v_settings || jsonb_build_object('title', repeat('あ', 101))), 'invalid_settings'),
      (format('select public.rename_event(%L, null, ''x'')', v_event), 'invalid_name'),
      (format('select public.rename_event(%L, repeat(''あ'', 101), ''x'')', v_event), 'invalid_name'),
      (format('select public.rename_event(%L, repeat(''あ'', 100), repeat(''あ'', 51))', v_event), 'invalid_name'),
      (format('select public.rename_event(%L, repeat(''あ'', 100), repeat(''あ'', 50))', v_event), 'ok'),
      (format('select public.add_children(%L, array[null])', v_event), 'invalid_name'),
      (format('select public.add_children(%L, array_fill(''x''::text, array[98]))', v_event), 'too_many_children'),
      (format('select public.rename_child(%L, null)', v_c[1]), 'invalid_name'),
      (format('select public.rename_child(%L, repeat(''あ'', 51))', v_c[1]), 'invalid_name'),
      (format('select public.rename_child(null, ''x'')'), 'not_found'),
      (format('select public.issue_access_links(%L, %L)', v_event,
        jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'token_hash', 'x'))), 'invalid_links'),
      (format('select public.issue_access_links(%L, %L)', v_other,
        jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'token_hash', pg_temp.hash_of('x')))), 'not_found')
  loop
    perform pg_temp.expect('入力値 ' || v_sql, pg_temp.error_as('authenticated', a, v_sql), v_expected);
  end loop;
  perform pg_temp.expect('他の案件の園児のURL', pg_temp.error_as('authenticated', b,
    format('select public.issue_access_links(%L, %L)', v_other,
      jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'token_hash', pg_temp.hash_of('x'))))), 'invalid_links');

  -- URLの発行。準備中は開いても利用できない。
  perform pg_temp.run_as('authenticated', a, format('select public.issue_access_links(%L, %L)', v_event,
    (select jsonb_agg(jsonb_build_object('child_id', c.id, 'token_hash', pg_temp.hash_of(c.name)))
     from public.children c where c.event_id = v_event)));
  perform pg_temp.expect('準備中のURL', pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('テスト園児01'))), null);
  -- 案内文の編集。差し込み項目の文だけを保存し、{URL} は必須。
  perform pg_temp.run_as('authenticated', a, format('select public.set_guide_template(%L, %L)',
    v_event, '{園児名}さん{園児名}へ' || chr(10) || '{面談名} {回答期限}' || chr(10) || '{URL}'));
  perform pg_temp.expect('案内文を保存できる', (select guide_template from public.events where id = v_event),
    '{園児名}さん{園児名}へ' || chr(10) || '{面談名} {回答期限}' || chr(10) || '{URL}');
  perform pg_temp.expect('案内文：{URL} がない', pg_temp.error_as('authenticated', a,
    format('select public.set_guide_template(%L, %L)', v_event, '{園児名}さんへ')), 'invalid_guide_template');
  perform pg_temp.expect('案内文：使えない差し込み項目', pg_temp.error_as('authenticated', a,
    format('select public.set_guide_template(%L, %L)', v_event, '{名前} {URL}')), 'invalid_guide_template');
  perform pg_temp.expect('案内文：1000文字まで', pg_temp.error_as('authenticated', a,
    format('select public.set_guide_template(%L, %L)', v_event, repeat('あ', 995) || '{URL}')), 'ok');
  perform pg_temp.expect('案内文：1001文字は保存できない', pg_temp.error_as('authenticated', a,
    format('select public.set_guide_template(%L, %L)', v_event, repeat('あ', 996) || '{URL}')), 'invalid_guide_template');
  perform pg_temp.expect('案内文：他の管理者は保存できない', pg_temp.error_as('authenticated', b,
    format('select public.set_guide_template(%L, %L)', v_event, '{URL}')), 'not_found');
  perform pg_temp.expect('案内文：テーブルには直接書き込めない', pg_temp.error_as('authenticated', a,
    format('update public.events set guide_template = %L where id = %L', '{URL}', v_event)), 'permission_denied');
  perform pg_temp.run_as('authenticated', a, format('select public.set_guide_template(%L)', v_event));
  perform pg_temp.expect('案内文：初期の案内文に戻せる',
    (select (guide_template is null)::text from public.events where id = v_event), 'true');

  perform pg_temp.expect('準備中のURLでは回答を受け付けない', pg_temp.error_as('service_role', null,
    format('select public.submit_response(%L, %L)', pg_temp.hash_of('テスト園児01'), format('{%s}', v_w[1]))),
    'link_unavailable');

  -- 他人の案件・園児は、読めず、どの関数でも操作できない。
  perform pg_temp.expect('他人からは見えない', pg_temp.run_as('authenticated', b, format(
    'select (select count(*) from public.events where id = %1$L)'
    || ' + (select count(*) from public.children where event_id = %1$L)'
    || ' + (select count(*) from public.slots where event_id = %1$L)'
    || ' + (select count(*) from public.choice_windows where event_id = %1$L)'
    || ' + (select count(id) from public.access_links where event_id = %1$L)', v_event)), '0');
  foreach v_sql in array array[
    format('select public.update_event_settings(%L, %L)', v_event, v_settings),
    format('select public.rename_event(%L, ''x'', ''x'')', v_event),
    format('select public.extend_answer_deadline(%L, now())', v_event),
    format('select public.start_collecting(%L)', v_event),
    format('select public.delete_event(%L)', v_event),
    format('select public.delete_ended_event(%L)', v_event),
    format('select public.add_children(%L, array[''x''])', v_event),
    format('select public.rename_child(%L, ''x'')', v_c[1]),
    format('select public.delete_child(%L)', v_c[1]),
    format('select public.set_child_excluded(%L, true)', v_c[1]),
    format('select public.issue_access_links(%L, ''[]'')', v_event),
    format('select public.set_link_distributed(%L, true)', v_c[1]),
    format('select public.start_adjusting(%L)', v_event),
    format('select public.save_auto_schedule(%L, 0, ''[]'', 1)', v_event),
    format('select public.save_manual_assignments(%L, 0, ''[]'')', v_event),
    format('select public.confirm_schedule(%L, 0)', v_event),
    format('select public.end_event(%L)', v_event)
  ] loop
    perform pg_temp.expect('他人の操作 ' || v_sql, pg_temp.error_as('authenticated', b, v_sql), 'not_found');
    perform pg_temp.expect('未ログインの操作 ' || v_sql,
      pg_temp.error_as('anon', null, v_sql), 'permission_denied');
  end loop;
  perform pg_temp.expect('直接の書き込み', pg_temp.error_as('authenticated', a,
    'update public.events set status = ''confirmed'''), 'permission_denied');

  -- 予定人数と、登録した人数による受付開始の可否（枠は3つ）
  declare
    v_planned uuid;
    v_count text;
  begin
    v_planned := pg_temp.run_as('authenticated', a, format('select public.create_event(%L)', v_settings));
    perform pg_temp.expect('予定人数は未設定でもよい',
      (select e.planned_child_count::text from public.events e where e.id = v_planned), null);
    foreach v_count in array array['1', '100', '25'] loop
      perform pg_temp.run_as('authenticated', a, format('select public.update_event_settings(%L, %L)', v_planned,
        v_settings || jsonb_build_object('planned_child_count', v_count::integer)));
      perform pg_temp.expect('予定人数の保存', pg_temp.run_as('authenticated', a,
        format('select planned_child_count from public.events where id = %L', v_planned)), v_count);
    end loop;
    foreach v_count in array array['0', '-1', '101', '99999999999', '"x"', '1.5'] loop
      perform pg_temp.expect('予定人数の誤り ' || v_count, pg_temp.error_as('authenticated', a,
        format('select public.update_event_settings(%L, %L)', v_planned,
          v_settings || jsonb_build_object('planned_child_count', v_count::jsonb))), 'invalid_settings');
    end loop;
    perform pg_temp.expect('誤りでは変わらない',
      (select e.planned_child_count::text from public.events e where e.id = v_planned), '25');
    perform pg_temp.expect('他人からは予定人数も見えない', pg_temp.run_as('authenticated', b,
      format('select planned_child_count from public.events where id = %L', v_planned)), null);

    -- 予定は25人でも、実際の登録人数（対象外を除く）で判定する。
    perform pg_temp.run_as('authenticated', a, format(
      'select public.add_children(%L, array[''x1'', ''x2'', ''x3'', ''x4''])', v_planned));
    perform pg_temp.expect('登録人数より枠が少ない開始', pg_temp.error_as('authenticated', a,
      format('select public.start_collecting(%L)', v_planned)), 'not_enough_slots');
    perform pg_temp.run_as('authenticated', a, format('select public.set_child_excluded(%L, true)',
      (select c.id from public.children c where c.event_id = v_planned and c.name = 'x4')));
    perform pg_temp.expect('登録人数と枠が同数の開始', pg_temp.error_as('authenticated', a,
      format('select public.start_collecting(%L)', v_planned)), 'ok');
  end;

  -- 受付開始。以後、設定は変えられない。
  perform pg_temp.expect('枠が足りない開始', pg_temp.error_as('authenticated', a, format(
    'select public.start_collecting(public.create_event(%L))', v_settings || '{"windows":[]}')), 'not_enough_slots');
  perform pg_temp.run_as('authenticated', a, format('select public.start_collecting(%L)', v_event));
  perform pg_temp.expect('受付後の設定変更', pg_temp.error_as('authenticated', a,
    format('select public.update_event_settings(%L, %L)', v_event, v_settings)), 'invalid_status');
  foreach v_sql in array array['null', '''2000-01-01T00:00:00Z''', '''infinity''', '''2099-01-13T17:01:00+09:00'''] loop
    perform pg_temp.expect('締切の延長 ' || v_sql, pg_temp.error_as('authenticated', a,
      format('select public.extend_answer_deadline(%L, %s)', v_event, v_sql)), 'invalid_deadline');
  end loop;
  perform pg_temp.expect('最初の枠より後への延長', pg_temp.error_as('authenticated', a, format(
    'select public.extend_answer_deadline(%L, ''2099-01-18T14:00:00+09:00'')', v_event)), 'deadline_not_before_first_slot');
  perform pg_temp.expect('締切前の調整開始', pg_temp.error_as('authenticated', a,
    format('select public.start_adjusting(%L)', v_event)), 'deadline_not_passed');

  -- 保護者の閲覧：自分の子どもの情報だけが返る。
  v_survey := pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('テスト園児01')));
  perform pg_temp.expect('受付中の表示', v_survey ->> 'view', 'open');
  perform pg_temp.expect('自分の名前', v_survey ->> 'child_name', 'テスト園児01');
  perform pg_temp.expect('他の園児の名前が含まれない', (v_survey::text like '%園児02%')::text, 'false');
  perform pg_temp.expect('存在しないURL', pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('存在しない'))), null);

  -- 保護者の回答：件数・重複・他の案件の時間帯・面談枠のID を拒否する。
  foreach v_sql in array array[
    '{}', format('{%s,%s,%s}', v_w[1], v_w[2], v_w[3])
  ] loop
    perform pg_temp.expect('希望の件数 ' || v_sql, pg_temp.error_as('service_role', null,
      format('select public.submit_response(%L, %L)', pg_temp.hash_of('テスト園児01'), v_sql)), 'invalid_choice_count');
  end loop;
  foreach v_sql in array array[
    format('{%s,%s}', v_w[1], v_w[1]), format('{%s}', v_other_window), format('{%s,NULL}', v_w[1]),
    format('{%s}', v_s[1])
  ] loop
    perform pg_temp.expect('希望の内容 ' || v_sql, pg_temp.error_as('service_role', null,
      format('select public.submit_response(%L, %L)', pg_temp.hash_of('テスト園児01'), v_sql)), 'invalid_choices');
  end loop;

  -- 園児01は時間帯1→時間帯2、園児02は時間帯1を希望。01は送り直して置き換える。
  foreach v_sql in array array[format('{%s}', v_w[3]), format('{%s,%s}', v_w[1], v_w[2])] loop
    perform pg_temp.run_as('service_role', null,
      format('select public.submit_response(%L, %L)', pg_temp.hash_of('テスト園児01'), v_sql));
  end loop;
  perform pg_temp.run_as('service_role', null,
    format('select public.submit_response(%L, %L)', pg_temp.hash_of('テスト園児02'), format('{%s}', v_w[1])));
  perform pg_temp.expect('送り直した回答', (
    select string_agg(array_position(v_w, r.window_id)::text, ',' order by r.rank)
    from public.response_choices r where r.child_id = v_c[1]), '1,2');

  -- URLの再発行：旧URLは使えず、新URLは使え、回答は残る。
  perform pg_temp.run_as('authenticated', a, format('select public.set_link_distributed(%L, true)', v_c[1]));
  perform pg_temp.run_as('authenticated', a, format('select public.issue_access_links(%L, %L)', v_event,
    jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'token_hash', pg_temp.hash_of('新01')))));
  perform pg_temp.expect('旧URLの閲覧', pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('テスト園児01'))), null);
  perform pg_temp.expect('旧URLの回答', pg_temp.error_as('service_role', null,
    format('select public.submit_response(%L, %L)', pg_temp.hash_of('テスト園児01'), format('{%s}', v_w[1]))), 'link_unavailable');
  v_survey := pg_temp.run_as('service_role', null, format('select public.get_survey(%L)', pg_temp.hash_of('新01')));
  perform pg_temp.expect('新URLの回答', jsonb_array_length(v_survey -> 'choices')::text, '2');
  perform pg_temp.expect('再発行すると未配布に戻る', (
    select count(*)::text from public.access_links l
    where l.child_id = v_c[1] and l.revoked_at is null and l.distributed_at is null), '1');

  -- 対象外にするとURLが使えず、戻すと使える。
  perform pg_temp.run_as('authenticated', a, format('select public.set_child_excluded(%L, true)', v_c[2]));
  perform pg_temp.expect('対象外のURL', pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('テスト園児02'))), null);
  perform pg_temp.run_as('authenticated', a, format('select public.set_child_excluded(%L, false)', v_c[2]));

  -- 締切後（時刻は変えられないため、締切を過去にする）
  update public.events e set answer_deadline = '2020-01-01T00:00:00Z' where e.id = v_event;
  perform pg_temp.expect('締切後の回答', pg_temp.error_as('service_role', null,
    format('select public.submit_response(%L, %L)', pg_temp.hash_of('新01'), format('{%s}', v_w[1]))), 'deadline_passed');
  v_survey := pg_temp.run_as('service_role', null, format('select public.get_survey(%L)', pg_temp.hash_of('新01')));
  perform pg_temp.expect('締切後の表示', v_survey ->> 'view', 'closed');
  perform pg_temp.expect('締切後は時間帯を返さない', jsonb_array_length(v_survey -> 'windows')::text, '0');

  -- 調整
  perform pg_temp.run_as('authenticated', a, format('select public.start_adjusting(%L)', v_event));
  select e.schedule_version, e.lottery_seed into v_version, v_seed from public.events e where e.id = v_event;
  perform pg_temp.expect('シードが作られる', (length(v_seed) > 0)::text, 'true');
  perform pg_temp.expect('希望外の自動割り当て', pg_temp.error_as('authenticated', a, format(
    'select public.save_auto_schedule(%L, %s, %L, 1)', v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[2], 'slot_id', v_s[2])))), 'invalid_assignment');
  v_sql := format('select public.save_auto_schedule(%L, %s, %L, 1)', v_event, v_version, jsonb_build_array(
    jsonb_build_object('child_id', v_c[1], 'slot_id', v_s[2]),
    jsonb_build_object('child_id', v_c[2], 'slot_id', v_s[1])));
  v_version := pg_temp.run_as('authenticated', a, v_sql);
  perform pg_temp.expect('実行の記録', (
    select format('%s,%s,%s', r.assigned_count, r.unassigned_count, r.rank_total)
    from public.adjustment_runs r where r.event_id = v_event and r.seed = v_seed), '2,0,3');
  perform pg_temp.expect('古い画面からの保存', pg_temp.error_as('authenticated', a, v_sql), 'schedule_changed');
  v_survey := pg_temp.run_as('service_role', null, format('select public.get_survey(%L)', pg_temp.hash_of('新01')));
  perform pg_temp.expect('確定前は日時を見せない', v_survey ->> 'meeting', null);

  -- 手動修正
  perform pg_temp.expect('未割り当てがいる確定', pg_temp.error_as('authenticated', a,
    format('select public.confirm_schedule(%L, %s)', v_event, v_version)), 'unassigned_children');
  v_sql := 'select public.save_manual_assignments(%L, %s, %L)';
  perform pg_temp.expect('合意のない希望外', pg_temp.error_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[3], 'slot_id', v_s[3])))), 'agreement_required');
  perform pg_temp.expect('使用中の枠', pg_temp.error_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[3], 'slot_id', v_s[1], 'is_agreed', true)))), 'slot_taken');
  perform pg_temp.expect('他の案件の枠', pg_temp.error_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[3], 'slot_id', v_other_slot, 'is_agreed', true)))), 'invalid_assignment');
  v_version := pg_temp.run_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[3], 'slot_id', v_s[3], 'is_agreed', true))));
  -- 園児01と02の枠を入れ替える（02には希望外のため、合意が必要）。
  v_version := pg_temp.run_as('authenticated', a, format(v_sql, v_event, v_version, jsonb_build_array(
    jsonb_build_object('child_id', v_c[1], 'slot_id', v_s[1]),
    jsonb_build_object('child_id', v_c[2], 'slot_id', v_s[2], 'is_agreed', true))));
  perform pg_temp.expect('入れ替えの結果', (
    select string_agg(format('%s:%s', array_position(v_s, x.slot_id), coalesce(x.choice_rank::text, '希望外')), ' '
      order by x.slot_id = v_s[2], x.slot_id = v_s[3])
    from public.assignments x where x.event_id = v_event), '1:1 3:希望外 2:希望外');

  -- 確定
  perform pg_temp.run_as('authenticated', a, format('select public.confirm_schedule(%L, %s)', v_event, v_version));
  perform pg_temp.expect('確定後の自動終了', (
    select (e.auto_end_at = '2099-01-25T00:00:00+09:00')::text from public.events e where e.id = v_event), 'true');
  perform pg_temp.expect('確定後の手動修正', pg_temp.error_as('authenticated', a,
    format(v_sql, v_event, v_version, '[]')), 'invalid_status');
  perform pg_temp.expect('確定後の対象外', pg_temp.error_as('authenticated', a,
    format('select public.set_child_excluded(%L, true)', v_c[1])), 'invalid_status');
  v_survey := pg_temp.run_as('service_role', null, format('select public.get_survey(%L)', pg_temp.hash_of('新01')));
  perform pg_temp.expect('確定日時の表示',
    ((v_survey #>> '{meeting,starts_at}')::timestamptz = '2099-01-18T14:00:00+09:00')::text, 'true');

  -- 手動終了
  perform pg_temp.run_as('authenticated', a, format('select public.end_event(%L)', v_event));
  perform pg_temp.expect('終了後のURL', pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('新01'))), null);
  perform pg_temp.expect('終了後のURLはすべて無効', (
    select count(*)::text from public.access_links l where l.event_id = v_event and l.revoked_at is null), '0');
  perform pg_temp.expect('終了後の操作', pg_temp.error_as('authenticated', a,
    format('select public.rename_child(%L, ''x'')', v_c[1])), 'event_ended');
  -- 施設間の分離：案件に関連するすべてのテーブルで、自分には見え、別の施設には見えない。
  foreach v_table in array array[
    'event_days', 'event_breaks', 'choice_windows', 'slots', 'children', 'access_links',
    'responses', 'response_choices', 'assignments', 'adjustment_runs'
  ] loop
    v_sql := format('select count(event_id) > 0 from public.%I where event_id = %L', v_table, v_event);
    perform pg_temp.expect('自分の施設のデータ ' || v_table, pg_temp.run_as('authenticated', a, v_sql)::boolean::text, 'true');
    perform pg_temp.expect('別の施設のデータ ' || v_table, pg_temp.run_as('authenticated', b, v_sql)::boolean::text, 'false');
  end loop;

  perform pg_temp.expect('終了後も管理者は見られる', pg_temp.run_as('authenticated', a,
    format('select count(*) from public.children where event_id = %L', v_event)), '3');
end
$test$;

------------------------------------------------------------------------------
-- 3. 受付中・調整中の中止（管理者Aが新しい案件を作る）
------------------------------------------------------------------------------

do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-0000000000a1';
  v_event uuid;
  v_child uuid;
  v_window uuid;
  v_status text;
  v_hash text;
begin
  foreach v_status in array array['preparing', 'collecting', 'adjusting'] loop
    v_hash := pg_temp.hash_of('中止 ' || v_status);
    v_event := pg_temp.run_as('authenticated', a, $sql$
      select public.create_event('{
        "title": "テスト面談", "class_name": "テスト組", "answer_deadline": "2099-01-12T17:00:00+09:00",
        "meeting_minutes": 15, "buffer_minutes": 0, "choice_window_minutes": 60,
        "max_choices": 1, "required_choices": 1,
        "days": [{"date":"2099-01-18","start_time":"14:00","end_time":"15:00","breaks":[]}],
        "windows": [{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T15:00:00+09:00",
          "slots": [{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"}]}]
      }')
    $sql$);
    select w.id into v_window from public.choice_windows w where w.event_id = v_event;
    perform pg_temp.run_as('authenticated', a, format('select public.add_children(%L, array[''テスト園児21''])', v_event));
    select c.id into v_child from public.children c where c.event_id = v_event;
    perform pg_temp.run_as('authenticated', a, format('select public.issue_access_links(%L, %L)', v_event,
      jsonb_build_array(jsonb_build_object('child_id', v_child, 'token_hash', v_hash))));

    if v_status = 'preparing' then
      -- 準備中は中止ではなく削除する。
      perform pg_temp.expect('準備中の中止', pg_temp.error_as('authenticated', a,
        format('select public.end_event(%L)', v_event)), 'invalid_status');
      perform pg_temp.run_as('authenticated', a, format('select public.delete_event(%L)', v_event));
      perform pg_temp.expect('準備中の削除', (
        select count(*)::text from public.children c where c.event_id = v_event), '0');
      continue;
    end if;

    perform pg_temp.run_as('authenticated', a, format('select public.start_collecting(%L)', v_event));
    if v_status = 'adjusting' then
      update public.events e set answer_deadline = '2020-01-01T00:00:00Z' where e.id = v_event;
      perform pg_temp.run_as('authenticated', a, format('select public.start_adjusting(%L)', v_event));
    end if;
    perform pg_temp.expect('中止前のURL ' || v_status, (pg_temp.run_as('service_role', null,
      format('select public.get_survey(%L)', v_hash)) is not null)::text, 'true');

    perform pg_temp.run_as('authenticated', a, format('select public.end_event(%L)', v_event));

    -- 開いたままの画面（Cookie）も、毎回同じハッシュで照合されるため使えなくなる。
    perform pg_temp.expect('中止後の閲覧 ' || v_status, pg_temp.run_as('service_role', null,
      format('select public.get_survey(%L)', v_hash)), null);
    perform pg_temp.expect('中止後の回答 ' || v_status, pg_temp.error_as('service_role', null,
      format('select public.submit_response(%L, %L)', v_hash, format('{%s}', v_window))), 'link_unavailable');
    perform pg_temp.expect('中止後のURL発行 ' || v_status, pg_temp.error_as('authenticated', a,
      format('select public.issue_access_links(%L, ''[]'')', v_event)), 'event_ended');
    perform pg_temp.expect('中止から30日後に削除 ' || v_status, (
      select (e.purge_at = ((now() at time zone 'Asia/Tokyo')::date + 30)::timestamp at time zone 'Asia/Tokyo')::text
      from public.events e where e.id = v_event), 'true');
    perform pg_temp.expect('中止後も管理者は見られる ' || v_status, pg_temp.run_as('authenticated', a,
      format('select count(*) from public.children where event_id = %L', v_event)), '1');
  end loop;
end
$test$;

-- 案件が残っている管理者のアカウントは削除できない。
do $test$
declare
  v_result text := '削除できた';
begin
  begin
    delete from auth.users u where u.id = '00000000-0000-4000-8000-0000000000a1';
  exception when foreign_key_violation or restrict_violation then
    v_result := '拒否';
  end;
  perform pg_temp.expect('案件が残る管理者の削除', v_result, '拒否');
end
$test$;

------------------------------------------------------------------------------
-- 3-2. 希望時間帯の中の枠：希望順位は時間帯の順位で、時間帯の外は希望外（管理者Aの新しい案件）
------------------------------------------------------------------------------

do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-0000000000a1';
  v_event uuid;
  v_c uuid[];
  v_s uuid[];
  v_w uuid[];
  v_version integer;
  v_sql text := 'select public.save_manual_assignments(%L, %s, %L)';
begin
  -- 60分単位：14時台（枠1〜3）と15時台（枠4〜6）。
  v_event := pg_temp.run_as('authenticated', a, $sql$
    select public.create_event('{
      "title": "テスト面談", "class_name": "テスト組", "answer_deadline": "2099-01-12T17:00:00+09:00",
      "meeting_minutes": 15, "buffer_minutes": 5, "choice_window_minutes": 60,
      "max_choices": 2, "required_choices": 1,
      "days": [{"date":"2099-01-18","start_time":"14:00","end_time":"16:00","breaks":[]}],
      "windows": [
        {"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T15:00:00+09:00","slots":[
          {"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"},
          {"starts_at":"2099-01-18T14:20:00+09:00","ends_at":"2099-01-18T14:35:00+09:00"},
          {"starts_at":"2099-01-18T14:40:00+09:00","ends_at":"2099-01-18T14:55:00+09:00"}]},
        {"starts_at":"2099-01-18T15:00:00+09:00","ends_at":"2099-01-18T16:00:00+09:00","slots":[
          {"starts_at":"2099-01-18T15:00:00+09:00","ends_at":"2099-01-18T15:15:00+09:00"},
          {"starts_at":"2099-01-18T15:20:00+09:00","ends_at":"2099-01-18T15:35:00+09:00"},
          {"starts_at":"2099-01-18T15:40:00+09:00","ends_at":"2099-01-18T15:55:00+09:00"}]}
      ]
    }')
  $sql$);
  select array_agg(s.id order by s.starts_at) into v_s from public.slots s where s.event_id = v_event;
  select array_agg(w.id order by w.starts_at) into v_w from public.choice_windows w where w.event_id = v_event;
  perform pg_temp.run_as('authenticated', a,
    format('select public.add_children(%L, array[''時間帯01'', ''時間帯02''])', v_event));
  select array_agg(c.id order by c.name) into v_c from public.children c where c.event_id = v_event;
  perform pg_temp.run_as('authenticated', a, format('select public.issue_access_links(%L, %L)', v_event,
    (select jsonb_agg(jsonb_build_object('child_id', c.id, 'token_hash', pg_temp.hash_of(c.name)))
     from public.children c where c.event_id = v_event)));
  perform pg_temp.run_as('authenticated', a, format('select public.start_collecting(%L)', v_event));

  -- 01は14時台だけ、02は15時台→14時台。
  perform pg_temp.run_as('service_role', null, format('select public.submit_response(%L, %L)',
    pg_temp.hash_of('時間帯01'), format('{%s}', v_w[1])));
  perform pg_temp.run_as('service_role', null, format('select public.submit_response(%L, %L)',
    pg_temp.hash_of('時間帯02'), format('{%s,%s}', v_w[2], v_w[1])));

  update public.events e set answer_deadline = '2020-01-01T00:00:00Z' where e.id = v_event;
  perform pg_temp.run_as('authenticated', a, format('select public.start_adjusting(%L)', v_event));
  select e.schedule_version into v_version from public.events e where e.id = v_event;

  -- 自動調整：希望した時間帯の外の枠は受け付けない。時間帯の中なら、どの枠でもその順位になる。
  perform pg_temp.expect('時間帯の外への自動割り当て', pg_temp.error_as('authenticated', a, format(
    'select public.save_auto_schedule(%L, %s, %L, 3)', v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'slot_id', v_s[4])))), 'invalid_assignment');
  v_version := pg_temp.run_as('authenticated', a, format('select public.save_auto_schedule(%L, %s, %L, 3)',
    v_event, v_version, jsonb_build_array(
      jsonb_build_object('child_id', v_c[1], 'slot_id', v_s[3]),
      jsonb_build_object('child_id', v_c[2], 'slot_id', v_s[2]))));
  perform pg_temp.expect('時間帯の順位で記録する', (
    select string_agg(x.choice_rank::text, ',' order by x.slot_id = v_s[2])
    from public.assignments x where x.event_id = v_event), '1,2');

  -- 手動修正：同じ時間帯の別の枠へは合意なしで移れ、時間帯の外へは合意が必要。
  v_version := pg_temp.run_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'slot_id', v_s[1]))));
  perform pg_temp.expect('同じ時間帯の別の枠', (
    select format('%s:%s', array_position(v_s, x.slot_id), x.choice_rank)
    from public.assignments x where x.child_id = v_c[1]), '1:1');
  perform pg_temp.expect('時間帯の外への手動修正', pg_temp.error_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[1], 'slot_id', v_s[5])))), 'agreement_required');
  v_version := pg_temp.run_as('authenticated', a, format(v_sql, v_event, v_version,
    jsonb_build_array(jsonb_build_object('child_id', v_c[2], 'slot_id', v_s[6]))));
  perform pg_temp.expect('第1希望の時間帯へ移る', (
    select x.choice_rank::text from public.assignments x where x.child_id = v_c[2]), '1');
end
$test$;

------------------------------------------------------------------------------
-- 4. 自動終了・自動削除（管理者Bの案件を使う）
------------------------------------------------------------------------------

do $test$
declare
  b constant uuid := '00000000-0000-4000-8000-0000000000b1';
  v_event uuid;
  v_child uuid;
begin
  select e.id into v_event from public.events e where e.owner_id = b;
  perform pg_temp.run_as('authenticated', b, format('select public.add_children(%L, array[''テスト園児11''])', v_event));
  select c.id into v_child from public.children c where c.event_id = v_event;
  perform pg_temp.run_as('authenticated', b, format('select public.issue_access_links(%L, %L)', v_event,
    jsonb_build_array(jsonb_build_object('child_id', v_child, 'token_hash', pg_temp.hash_of('テスト園児11')))));
  perform pg_temp.run_as('authenticated', b, format('select public.start_collecting(%L)', v_event));

  -- 自動終了の期限を過ぎた。定期実行の前でも、URLも操作も使えない。管理者は見られる。
  update public.events e set auto_end_at = now() - interval '1 day' where e.id = v_event;
  perform pg_temp.expect('自動終了後のURL', pg_temp.run_as('service_role', null,
    format('select public.get_survey(%L)', pg_temp.hash_of('テスト園児11'))), null);
  perform pg_temp.expect('自動終了後の操作', pg_temp.error_as('authenticated', b,
    format('select public.rename_child(%L, ''x'')', v_child)), 'event_ended');
  perform pg_temp.expect('自動終了後も管理者は見られる', pg_temp.run_as('authenticated', b,
    format('select count(*) from public.children where event_id = %L', v_event)), '1');

  -- 定期実行は、本来の終了時点を記録する。
  perform pg_temp.assert_safe_to_test();
  perform private.run_daily_maintenance();
  perform pg_temp.expect('定期実行で終了', (
    select (e.status = 'ended' and e.ended_at = now() - interval '1 day')::text
    from public.events e where e.id = v_event), 'true');

  -- 削除の期限を過ぎた。定期実行の前でも、管理者からも見えない（E20）。
  update public.events e
  set auto_end_at = now() - interval '40 days', ended_at = now() - interval '40 days'
  where e.id = v_event;
  perform pg_temp.expect('削除期限後は見えない', pg_temp.run_as('authenticated', b, format(
    'select (select count(*) from public.events where id = %1$L)'
    || ' + (select count(*) from public.children where event_id = %1$L)'
    || ' + (select count(*) from public.slots where event_id = %1$L)', v_event)), '0');
  perform pg_temp.expect('削除期限後の操作', pg_temp.error_as('authenticated', b,
    format('select public.rename_child(%L, ''x'')', v_child)), 'not_found');

  -- 定期実行で、関連データもすべて消える（T20）。期限前の案件は残る。
  perform pg_temp.assert_safe_to_test();
  perform private.run_daily_maintenance();
  perform pg_temp.expect('定期実行で削除', (
    select (select count(*) from public.events e where e.id = v_event)
      + (select count(*) from public.children c where c.event_id = v_event)
      + (select count(*) from public.slots s where s.event_id = v_event)
      + (select count(*) from public.choice_windows w where w.event_id = v_event)
      + (select count(*) from public.access_links l where l.event_id = v_event))::text, '0');
  perform pg_temp.expect('期限前の案件は残る', (
    select (count(*) > 0)::text from public.events e
    where e.owner_id = '00000000-0000-4000-8000-0000000000a1'), 'true');
end
$test$;

------------------------------------------------------------------------------
-- 5. 定期実行の登録と、長く止まっていた後の再開（工程9）
------------------------------------------------------------------------------

do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-0000000000a1';
  v_role text;
  v_command text;
begin
  -- 毎日、日本時間の 3:10 に自動終了・削除、3:30 に実行履歴の整理を行う（登録の時刻は世界標準時）。
  perform pg_temp.expect('定期実行の登録', (
    select string_agg(format('%s %s %s', j.jobname, j.schedule, j.active), ', ' order by j.jobname)
    from cron.job j),
    'daily-maintenance 10 18 * * * t, daily-maintenance-history 30 18 * * * t');
  foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
    perform pg_temp.expect('定期実行の登録に触れない ' || v_role,
      has_schema_privilege(v_role, 'cron', 'usage')::text, 'false');
  end loop;

  -- プロジェクトの停止中に、終了や削除の期限を過ぎた案件。期限と経過日数の組み合わせを作る。
  -- （auto_end：自動終了の期限、ended：手動で終了した日。どちらも何日前か）
  create temporary table stopped_events (
    label text primary key, id uuid default gen_random_uuid(), status text,
    auto_end integer, ended integer, expected text
  ) on commit drop;
  insert into stopped_events (label, status, auto_end, ended, expected) values
    ('受付中のまま、終了も削除も期限切れ', 'collecting', 200, null, 'deleted'),
    ('準備中のまま、終了も削除も期限切れ', 'preparing', 31, null, 'deleted'),
    ('確定後、終了も削除も期限切れ', 'confirmed', 45, null, 'deleted'),
    ('手動終了の後、削除の期限切れ', 'ended', -10, 31, 'deleted'),
    ('終了だけ期限切れ', 'confirmed', 10, null, 'ended'),
    ('手動終了の後、削除の期限前', 'ended', -10, 29, 'ended'),
    ('どちらも期限前', 'collecting', -1, null, 'collecting'),
    ('処理に失敗する案件', 'confirmed', 60, null, 'deleted');
  insert into public.events (id, owner_id, title, class_name, status, answer_deadline,
    meeting_minutes, buffer_minutes, max_choices, required_choices, lottery_seed, auto_end_at, ended_at)
  select t.id, a, t.label, 'テスト組', t.status, '2026-01-12T08:00:00Z', 15, 5, 1, 1, 'seed',
    now() - make_interval(days => t.auto_end), now() - make_interval(days => t.ended)
  from stopped_events t;
  insert into public.children (event_id, name) select t.id, 'テスト園児31' from stopped_events t;

  -- 再開した直後（定期実行の前）でも、削除の期限を過ぎた案件は管理者に見えない（E20）。
  grant select on stopped_events to authenticated;
  perform pg_temp.expect('再開直後に見える案件', pg_temp.run_as('authenticated', a, format(
    'select count(*) from public.events e where e.id in (select t.id from %s t)',
    'stopped_events'::regclass)), '3');

  -- 1件の処理が失敗しても、ほかの案件は処理される（E19）。
  create function pg_temp.fail_delete() returns trigger language plpgsql as $fail$
  begin
    if old.title = '処理に失敗する案件' then raise exception 'test_failure'; end if;
    return old;
  end
  $fail$;
  create trigger fail_delete before delete on public.events
    for each row execute function pg_temp.fail_delete();

  -- 登録してある命令そのものを、1回だけ実行する。
  select j.command into v_command from cron.job j where j.jobname = 'daily-maintenance';
  perform pg_temp.assert_safe_to_test();
  execute v_command;
  perform pg_temp.expect('再開後、1回の実行でまとめて処理する', (
    select string_agg(t.label, ', ' order by t.label) from stopped_events t
    left join public.events e on e.id = t.id
    where coalesce(e.status, 'deleted') <> t.expected), '処理に失敗する案件');
  perform pg_temp.expect('遅れて終了しても、本来の期限を記録する', (
    select (e.ended_at = e.auto_end_at and e.purge_at < now() + interval '21 days')::text
    from public.events e join stopped_events t on t.id = e.id where t.label = '終了だけ期限切れ'), 'true');

  -- 失敗の原因がなくなれば、次の実行で削除される。何度実行しても結果は変わらない。
  drop trigger fail_delete on public.events;
  for i in 1..2 loop
    execute v_command;
    perform pg_temp.expect('次の実行で再処理する', (
      select count(*)::text from stopped_events t
      left join public.events e on e.id = t.id
      where coalesce(e.status, 'deleted') <> t.expected), '0');
  end loop;
  perform pg_temp.expect('園児の情報も残らない', (
    select count(*)::text from public.children c join stopped_events t on t.id = c.event_id), '3');

  -- 実行履歴の整理の命令も実行できる。
  select j.command into v_command from cron.job j where j.jobname = 'daily-maintenance-history';
  execute v_command;
end
$test$;

------------------------------------------------------------------------------
-- 6. 終了した案件の手動削除（工程9-2）
------------------------------------------------------------------------------

-- 関連データがすべてそろった案件を作る（終了・削除の期限は、何日前かで指定する）。
create function pg_temp.add_full_event(
  p_owner uuid, p_title text, p_status text, p_auto_end integer, p_ended integer
) returns uuid language plpgsql as $$
declare
  v_event uuid;
  v_day uuid;
  v_window uuid;
  v_slot uuid;
  v_child uuid;
begin
  insert into public.events (owner_id, title, class_name, status, answer_deadline, meeting_minutes,
    buffer_minutes, max_choices, required_choices, lottery_seed, auto_end_at, ended_at)
  values (p_owner, p_title, 'テスト組', p_status, '2026-01-12T08:00:00Z', 15, 5, 1, 1, 'seed',
    now() - make_interval(days => p_auto_end), now() - make_interval(days => p_ended))
  returning id into v_event;
  insert into public.event_days (event_id, date, start_time, end_time)
  values (v_event, '2026-01-19', '14:00', '15:00') returning id into v_day;
  insert into public.event_breaks (event_id, event_day_id, start_time, end_time)
  values (v_event, v_day, '14:30', '14:40');
  insert into public.choice_windows (event_id, starts_at, ends_at)
  values (v_event, '2026-01-19T05:00:00Z', '2026-01-19T06:00:00Z') returning id into v_window;
  insert into public.slots (event_id, window_id, starts_at, ends_at)
  values (v_event, v_window, '2026-01-19T05:00:00Z', '2026-01-19T05:15:00Z') returning id into v_slot;
  insert into public.children (event_id, name) values (v_event, 'テスト園児41') returning id into v_child;
  insert into public.access_links (event_id, child_id, token_hash)
  values (v_event, v_child, pg_temp.hash_of(v_event::text));
  insert into public.responses (event_id, child_id) values (v_event, v_child);
  insert into public.response_choices (event_id, child_id, rank, window_id) values (v_event, v_child, 1, v_window);
  insert into public.assignments (event_id, child_id, slot_id, source, choice_rank)
  values (v_event, v_child, v_slot, 'auto', 1);
  insert into public.adjustment_runs (event_id, seed, algorithm_version, assigned_count, unassigned_count, rank_total)
  values (v_event, 'seed', 3, 1, 0, 1);
  return v_event;
end
$$;

-- 案件と関連データの行数を、public の全テーブルから数える（テーブルが増えても漏れない）。
create function pg_temp.count_rows_of(p_event_id uuid) returns text language plpgsql as $$
declare
  v_table text;
  v_count integer;
  v_result text := '';
begin
  for v_table in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by c.relname
  loop
    execute format('select count(*) from public.%I where %I = $1', v_table,
      case v_table when 'events' then 'id' else 'event_id' end) into v_count using p_event_id;
    v_result := v_result || v_count;
  end loop;
  return v_result;
end
$$;

do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-0000000000a1';
  b constant uuid := '00000000-0000-4000-8000-0000000000b1';
  v_sql constant text := 'select public.delete_ended_event(%L)';
  v_status text;
  v_event uuid;
  v_kept uuid;
  v_due uuid;
  v_command text;
begin
  v_kept := pg_temp.add_full_event(a, '残る案件', 'ended', -10, 1);
  perform pg_temp.expect('関連データがすべてそろっている', pg_temp.count_rows_of(v_kept), repeat('1', 11));

  -- 進行中の案件は、状態によらず削除できない。
  foreach v_status in array array['preparing', 'collecting', 'adjusting', 'confirmed'] loop
    v_event := pg_temp.add_full_event(a, '進行中', v_status, -10, null);
    perform pg_temp.expect('終了前の手動削除 ' || v_status,
      pg_temp.error_as('authenticated', a, format(v_sql, v_event)), 'invalid_status');
    perform pg_temp.expect('終了前の案件は残る ' || v_status, pg_temp.count_rows_of(v_event), repeat('1', 11));
  end loop;

  -- 他人の案件・存在しない案件は区別しない。未ログイン・保護者用の権限では実行できない。
  perform pg_temp.expect('他人の案件の手動削除',
    pg_temp.error_as('authenticated', b, format(v_sql, v_kept)), 'not_found');
  perform pg_temp.expect('存在しない案件の手動削除',
    pg_temp.error_as('authenticated', a, format(v_sql, gen_random_uuid())), 'not_found');
  foreach v_status in array array['anon', 'service_role'] loop
    perform pg_temp.expect('手動削除の権限 ' || v_status,
      pg_temp.error_as(v_status, a, format(v_sql, v_kept)), 'permission_denied');
  end loop;
  perform pg_temp.expect('拒否された案件は残る', pg_temp.count_rows_of(v_kept), repeat('1', 11));

  -- 終了・中止した案件と、自動終了の期限を過ぎた案件（定期実行の前）は削除でき、関連データも残らない。
  foreach v_event in array array[
    pg_temp.add_full_event(a, '終了済み', 'ended', -10, 1),
    pg_temp.add_full_event(a, '自動終了の期限切れ', 'confirmed', 1, null)
  ] loop
    perform pg_temp.run_as('authenticated', a, format(v_sql, v_event));
    perform pg_temp.expect('手動削除で何も残らない', pg_temp.count_rows_of(v_event), repeat('0', 11));
    perform pg_temp.expect('2回目の手動削除',
      pg_temp.error_as('authenticated', a, format(v_sql, v_event)), 'not_found');
  end loop;
  perform pg_temp.expect('ほかの案件は残る', pg_temp.count_rows_of(v_kept), repeat('1', 11));

  -- 自動削除の期限を過ぎた案件は、見えないものとして扱う（削除は定期実行が行う）。
  v_due := pg_temp.add_full_event(a, '削除期限切れ', 'ended', -10, 31);
  perform pg_temp.expect('削除期限後の手動削除',
    pg_temp.error_as('authenticated', a, format(v_sql, v_due)), 'not_found');

  -- 自動処理が対象を選んでから処理するまでの間に、手動で削除された場合。
  -- 削除期限切れの案件の自動削除をきっかけに、処理待ちの案件を手動削除して再現する。
  v_event := pg_temp.add_full_event(a, '先に手動削除される', 'confirmed', 1, null);
  create temporary table raced (id uuid, done boolean default false) on commit drop;
  insert into raced (id) values (v_event);
  create function pg_temp.delete_meanwhile() returns trigger language plpgsql as $race$
  begin
    if old.title = '削除期限切れ' then
      delete from public.events e using raced r where e.id = r.id and e.status = 'confirmed';
      update raced set done = found;
    end if;
    return old;
  end
  $race$;
  create trigger delete_meanwhile before delete on public.events
    for each row execute function pg_temp.delete_meanwhile();
  select j.command into v_command from cron.job j where j.jobname = 'daily-maintenance';
  perform pg_temp.assert_safe_to_test();
  execute v_command;
  drop trigger delete_meanwhile on public.events;
  perform pg_temp.expect('自動処理の途中で手動削除された', (select r.done::text from raced r), 'true');
  perform pg_temp.expect('どちらの案件も残らない',
    pg_temp.count_rows_of(v_event) || pg_temp.count_rows_of(v_due), repeat('0', 22));
  perform pg_temp.expect('自動処理の後も、ほかの案件は残る', pg_temp.count_rows_of(v_kept), repeat('1', 11));
end
$test$;

rollback;
