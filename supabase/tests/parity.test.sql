-- アプリ側とDB側の判定の一致テスト（docs/design.md 13章）
--
-- 下の JSON の例を、DB（このファイル）とアプリ（src/domain/parity.test.ts）の両方に通す。
-- 例を追加すると両方のテストに反映される。最後に必ず取り消すため、データは残らない。
-- 安全策は database.test.sql と同じ（環境の宣言がなければ中止する）。

begin;

select set_config('meeting_scheduler.in_transaction', 'on', true);
do $$
begin
  if current_setting('meeting_scheduler.in_transaction', true) is distinct from 'on'
    or current_setting('meeting_scheduler.test_environment', true) is distinct from 'on'
  then
    raise exception '中止: テスト専用の環境だと確認できません。';
  end if;
end
$$;

insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000a1');
select set_config(
  'request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1"}', true
);

do $test$
declare
  v_cases constant jsonb := $json$
{
  "autoEnd": [
    { "kind": "confirmed", "at": "2027-01-22T16:40:00+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "kind": "confirmed", "at": "2027-01-22T00:00:00+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "kind": "confirmed", "at": "2027-01-22T08:59:00+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "kind": "confirmed", "at": "2027-01-22T09:00:00+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "kind": "confirmed", "at": "2027-01-22T23:59:59.999+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "kind": "confirmed", "at": "2027-12-31T10:00:00+09:00", "expected": "2028-01-07T00:00:00+09:00" },
    { "kind": "confirmed", "at": "2028-02-25T10:00:00+09:00", "expected": "2028-03-03T00:00:00+09:00" },
    { "kind": "abandoned", "at": "2027-01-22T16:40:00+09:00", "expected": "2027-02-21T00:00:00+09:00" },
    { "kind": "abandonedWithoutSlots", "at": "2026-12-10T09:00:00+09:00", "expected": "2027-01-09T00:00:00+09:00" },
    { "kind": "purge", "at": "2027-01-29T00:00:00+09:00", "expected": "2027-02-28T00:00:00+09:00" },
    { "kind": "purge", "at": "2027-01-23T15:00:00+09:00", "expected": "2027-02-22T00:00:00+09:00" },
    { "kind": "purge", "at": "2027-02-21T00:00:00+09:00", "expected": "2027-03-23T00:00:00+09:00" },
    { "kind": "purge", "at": "2028-01-31T08:59:00+09:00", "expected": "2028-03-01T00:00:00+09:00" }
  ],
  "ended": [
    { "manual": null, "now": "2027-01-28T23:59:59.999+09:00", "expected": null },
    { "manual": null, "now": "2027-01-29T00:00:00+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "manual": null, "now": "2027-03-01T00:00:00+09:00", "expected": "2027-01-29T00:00:00+09:00" },
    { "manual": "2027-01-23T15:00:00+09:00", "now": "2027-01-23T15:00:00+09:00", "expected": "2027-01-23T15:00:00+09:00" },
    { "manual": "2027-01-23T15:00:00+09:00", "now": "2027-03-01T00:00:00+09:00", "expected": "2027-01-23T15:00:00+09:00" },
    { "manual": "2027-02-05T00:00:00+09:00", "now": "2027-02-05T00:00:00+09:00", "expected": "2027-01-29T00:00:00+09:00" }
  ],
  "confirmable": [
    { "lastMeeting": "2027-01-22T16:40:00+09:00", "now": "2027-01-28T23:59:59.999+09:00", "expected": true },
    { "lastMeeting": "2027-01-22T16:40:00+09:00", "now": "2027-01-29T00:00:00+09:00", "expected": false }
  ],
  "reached": [
    { "limit": "2027-01-12T17:00:00+09:00", "now": "2027-01-12T16:59:59.999+09:00", "expected": false },
    { "limit": "2027-01-12T17:00:00+09:00", "now": "2027-01-12T17:00:00+09:00", "expected": true }
  ],
  "deadline": [
    { "deadline": "2099-01-18T13:55:00+09:00", "expected": true },
    { "deadline": "2099-01-18T14:00:00+09:00", "expected": false },
    { "deadline": "2099-01-18T14:05:00+09:00", "expected": false }
  ],
  "settings": [
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [["15:00", "15:30"]], "expected": true },
    { "meeting": 15, "buffer": 0, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": true },
    { "meeting": 15, "buffer": 10, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": true },
    { "meeting": 15, "buffer": 15, "days": [["2099-01-18", "14:00", "17:00"], ["2099-01-19", "14:00", "17:00"]], "breaks": [], "expected": true },
    { "meeting": 0, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": -15, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 12, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 7.5, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": -5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 3, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "17:00", "14:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:00", "14:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:03", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:00", "24:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-02-30", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:00", "15:00"], ["2099-01-18", "16:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [["15:30", "15:00"]], "expected": false },
    { "meeting": 15, "buffer": 5, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [["15:00", "15:02"]], "expected": false },
    { "meeting": 15, "buffer": 5, "window": 30, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": true },
    { "meeting": 30, "buffer": 5, "window": 30, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": true },
    { "meeting": 60, "buffer": 0, "window": 60, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": true },
    { "meeting": 45, "buffer": 5, "window": 30, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 65, "buffer": 5, "window": 60, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "window": 45, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false },
    { "meeting": 15, "buffer": 5, "window": 0, "days": [["2099-01-18", "14:00", "17:00"]], "breaks": [], "expected": false }
  ],
  "requiredChoices": [
    { "window": 60, "days": [["2099-01-18", "14:00", "17:00"]], "required": 3, "expected": true },
    { "window": 60, "days": [["2099-01-18", "14:00", "17:00"]], "required": 4, "expected": false },
    { "window": 30, "days": [["2099-01-18", "14:00", "15:00"]], "required": 2, "expected": true },
    { "window": 30, "days": [["2099-01-18", "14:00", "15:00"]], "required": 3, "expected": false },
    { "window": 60, "days": [["2099-01-18", "14:00", "15:30"]], "required": 2, "expected": true },
    { "window": 60, "days": [["2099-01-18", "14:00", "15:30"]], "required": 3, "expected": false },
    { "window": 60, "days": [["2099-01-18", "14:00", "15:00"], ["2099-01-19", "14:00", "15:00"]], "required": 2, "expected": true },
    { "window": 60, "days": [["2099-01-18", "14:00", "15:00"], ["2099-01-19", "14:00", "15:00"]], "required": 3, "expected": false }
  ]
}
$json$;
  v_case jsonb;
  v_at timestamptz;
  v_actual text;
  v_expected text;
  v_settings jsonb;
begin
  for v_case in select * from jsonb_array_elements(v_cases -> 'autoEnd') loop
    v_at := v_case ->> 'at';
    v_actual := case v_case ->> 'kind'
      when 'confirmed' then private.get_confirmed_auto_end_at(v_at)
      when 'abandoned' then private.get_abandoned_auto_end_at(v_at, '2000-01-01')
      when 'abandonedWithoutSlots' then private.get_abandoned_auto_end_at(null, v_at)
      when 'purge' then private.get_purge_at(v_at)
    end;
    v_expected := (v_case ->> 'expected')::timestamptz;
    assert v_actual = v_expected, format('autoEnd: %s -> %s', v_case, v_actual);
  end loop;

  for v_case in select * from jsonb_array_elements(v_cases -> 'ended') loop
    v_actual := private.get_ended_at(
      (v_case ->> 'manual')::timestamptz,
      '2027-01-29T00:00:00+09:00',
      (v_case ->> 'now')::timestamptz
    );
    v_expected := (v_case ->> 'expected')::timestamptz;
    assert v_actual is not distinct from v_expected, format('ended: %s -> %s', v_case, v_actual);
  end loop;

  for v_case in select * from jsonb_array_elements(v_cases -> 'confirmable') loop
    v_actual := not private.has_reached(
      private.get_confirmed_auto_end_at((v_case ->> 'lastMeeting')::timestamptz),
      (v_case ->> 'now')::timestamptz
    );
    assert v_actual = v_case ->> 'expected', format('confirmable: %s -> %s', v_case, v_actual);
  end loop;

  for v_case in select * from jsonb_array_elements(v_cases -> 'reached') loop
    v_actual := private.has_reached(
      (v_case ->> 'limit')::timestamptz, (v_case ->> 'now')::timestamptz
    );
    assert v_actual = v_case ->> 'expected', format('reached: %s -> %s', v_case, v_actual);
  end loop;

  -- 締切と設定は、実際に案件を作れるかどうかで確かめる。最初の枠は 2099-01-18 14:00
  for v_case in select * from jsonb_array_elements(v_cases -> 'deadline') loop
    v_settings := jsonb_build_object(
      'title', 'テスト面談', 'class_name', 'テスト組', 'max_choices', 1, 'required_choices', 1,
      'meeting_minutes', 15, 'buffer_minutes', 5, 'choice_window_minutes', 60,
      'answer_deadline', v_case ->> 'deadline',
      'days', '[{"date":"2099-01-18","start_time":"14:00","end_time":"17:00","breaks":[]}]'::jsonb,
      'windows', '[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T15:00:00+09:00",
        "slots":[{"starts_at":"2099-01-18T14:00:00+09:00","ends_at":"2099-01-18T14:15:00+09:00"}]}]'::jsonb
    );
    begin
      perform public.create_event(v_settings);
      v_actual := 'true';
    exception when raise_exception then
      v_actual := case sqlerrm when 'deadline_not_before_first_slot' then 'false' else sqlerrm end;
    end;
    assert v_actual = v_case ->> 'expected', format('deadline: %s -> %s', v_case, v_actual);
  end loop;

  for v_case in select * from jsonb_array_elements(v_cases -> 'settings') loop
    v_settings := jsonb_build_object(
      'title', 'テスト面談', 'class_name', 'テスト組', 'max_choices', 1, 'required_choices', 1,
      'meeting_minutes', v_case -> 'meeting', 'buffer_minutes', v_case -> 'buffer',
      -- 希望時間帯の単位がない例は60分（アプリ側も同じ）
      'choice_window_minutes', coalesce(v_case -> 'window', '60'),
      'answer_deadline', '2099-01-12T17:00:00+09:00',
      'windows', '[]'::jsonb,
      -- 除外時間は、すべての実施日に同じものを付ける。
      'days', (
        select jsonb_agg(jsonb_build_object(
          'date', d -> 0, 'start_time', d -> 1, 'end_time', d -> 2,
          'breaks', (
            select coalesce(
              jsonb_agg(jsonb_build_object('start_time', b -> 0, 'end_time', b -> 1)), '[]'
            )
            from jsonb_array_elements(v_case -> 'breaks') as b
          )
        ))
        from jsonb_array_elements(v_case -> 'days') as d
      )
    );
    begin
      perform public.create_event(v_settings);
      v_actual := 'true';
    exception when raise_exception then
      v_actual := case sqlerrm when 'invalid_settings' then 'false' else sqlerrm end;
    end;
    assert v_actual = v_case ->> 'expected', format('settings: %s -> %s', v_case, v_actual);
  end loop;

  -- 必須回答数と希望時間帯の数。時間帯は、各日の開始時刻から単位ごとに区切り（最後は終了時刻まで）、
  -- それぞれの初めに面談枠（15分）を1つ置く（アプリ側の生成と同じ数になる例だけを使う）。
  for v_case in select * from jsonb_array_elements(v_cases -> 'requiredChoices') loop
    v_settings := jsonb_build_object(
      'title', 'テスト面談', 'class_name', 'テスト組',
      'max_choices', 5, 'required_choices', v_case -> 'required',
      'meeting_minutes', 15, 'buffer_minutes', 5,
      'choice_window_minutes', v_case -> 'window',
      'answer_deadline', '2099-01-12T17:00:00+09:00',
      'days', (
        select jsonb_agg(jsonb_build_object(
          'date', d -> 0, 'start_time', d -> 1, 'end_time', d -> 2, 'breaks', '[]'::jsonb
        ))
        from jsonb_array_elements(v_case -> 'days') as d
      ),
      'windows', (
        select jsonb_agg(jsonb_build_object(
          'starts_at', w.starts_at,
          'ends_at', least(w.starts_at + make_interval(mins => (v_case ->> 'window')::integer), w.day_end),
          'slots', jsonb_build_array(jsonb_build_object(
            'starts_at', w.starts_at, 'ends_at', w.starts_at + interval '15 minutes'))
        ) order by w.starts_at)
        from jsonb_array_elements(v_case -> 'days') as d
        cross join lateral (
          select
            ((d ->> 0)::date + (d ->> 2)::time) at time zone 'Asia/Tokyo' as day_end,
            generate_series(
              ((d ->> 0)::date + (d ->> 1)::time) at time zone 'Asia/Tokyo',
              ((d ->> 0)::date + (d ->> 2)::time) at time zone 'Asia/Tokyo' - interval '1 minute',
              make_interval(mins => (v_case ->> 'window')::integer)
            ) as starts_at
        ) w
      )
    );
    begin
      perform public.create_event(v_settings);
      v_actual := 'true';
    exception when raise_exception then
      v_actual := case sqlerrm when 'not_enough_windows' then 'false' else sqlerrm end;
    end;
    assert v_actual = v_case ->> 'expected', format('requiredChoices: %s -> %s', v_case, v_actual);
  end loop;
end
$test$;

rollback;
