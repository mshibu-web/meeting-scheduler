-- 【デモ用DB専用】架空のデモデータを入れ直す（docs/deployment.md 段階2）。
--
-- マイグレーションではない。実行は scripts/seed-demo.mjs から行う（接続先の確認が済んでいないと、ここで中止する）。
--
-- - すべての管理者アカウントに、同じ3つの案件を作る（デモ用DBのアカウントは、すべて見てもらう人のもの）。
-- - 面談名が「【デモ】」で始まる案件だけを削除して作り直す。ほかの案件には触れない。
-- - 日付は実行した日を基準にする。期限を過ぎると通常どおり自動で終了・削除されるため、その後は入れ直す。
-- - 個別URLのトークンは作らない（照合用の値だけを乱数で入れる）。使えるURLは、画面の「再発行」で作る。

begin;

do $$
begin
  if current_setting('meeting_scheduler.target_project', true)
    is distinct from 'meeting-scheduler-demo'
  then
    raise exception '中止: 接続先が meeting-scheduler-demo だと確認できません。';
  end if;
  if not exists (select 1 from auth.users) then
    raise exception '中止: 管理者アカウントがありません。先に作成してください。';
  end if;
end
$$;

-- p_from 以後の平日を、p_count 日分返す。
create or replace function pg_temp.weekdays(p_from date, p_count integer) returns date[]
language sql as $$
  select array_agg(d.day order by d.day)
  from (
    select p_from + n as day
    from generate_series(0, p_count * 2 + 2) as n
    where extract(isodow from p_from + n) < 6
    order by n
    limit p_count
  ) d
$$;

-- 回答受付中の案件を、画面と同じDB関数で作る。
-- 各日14:00〜17:00、面談15分・準備5分、希望時間帯は60分単位（1つの時間帯に3枠）。
create or replace function pg_temp.add_event(
  p_title text, p_class_name text, p_days date[], p_deadline timestamptz, p_names text[]
) returns uuid language plpgsql as $$
declare
  v_event uuid;
begin
  v_event := public.create_event(jsonb_build_object(
    'title', p_title,
    'class_name', p_class_name,
    'planned_child_count', cardinality(p_names),
    'answer_deadline', p_deadline,
    'meeting_minutes', 15,
    'buffer_minutes', 5,
    'choice_window_minutes', 60,
    'max_choices', 5,
    'required_choices', 3,
    'days', (
      select jsonb_agg(jsonb_build_object(
        'date', d.day, 'start_time', '14:00', 'end_time', '17:00', 'breaks', '[]'::jsonb
      ))
      from unnest(p_days) as d (day)
    ),
    'windows', (
      select jsonb_agg(jsonb_build_object(
        'starts_at', w.starts_at,
        'ends_at', w.starts_at + interval '1 hour',
        'slots', (
          select jsonb_agg(jsonb_build_object(
            'starts_at', w.starts_at + make_interval(mins => m),
            'ends_at', w.starts_at + make_interval(mins => m + 15)
          ))
          from unnest(array[0, 20, 40]) as m
        )
      ) order by w.starts_at)
      from (
        select (d.day + make_time(h, 0, 0)) at time zone 'Asia/Tokyo' as starts_at
        from unnest(p_days) as d (day), generate_series(14, 16) as h
      ) w
    )
  ));
  perform public.add_children(v_event, p_names);
  perform public.issue_access_links(v_event, (
    select jsonb_agg(jsonb_build_object(
      'child_id', c.id,
      'token_hash',
      encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex')
    ))
    from public.children c where c.event_id = v_event
  ));
  perform public.set_link_distributed(c.id, true) from public.children c where c.event_id = v_event;
  perform public.start_collecting(v_event);
  return v_event;
end
$$;

-- p_child_number 番目（登録順）の園児が、p_window_numbers 番目（時刻の順）の時間帯を、第1希望から順に回答する。
create or replace function pg_temp.answer(p_event uuid, p_child_number integer, p_window_numbers integer[])
returns void language sql as $$
  select public.submit_response(
    (
      select a.token_hash
      from (
        select c.id, row_number() over (order by c.registration_order) as number
        from public.children c where c.event_id = p_event
      ) c
      join public.access_links a on a.child_id = c.id and a.revoked_at is null
      where c.number = p_child_number
    ),
    (
      select array_agg(w.id order by n.rank)
      from unnest(p_window_numbers) with ordinality as n (number, rank)
      join (
        select w.id, row_number() over (order by w.starts_at) as number
        from public.choice_windows w where w.event_id = p_event
      ) w using (number)
    )
  )
$$;

-- 遅い時刻ほど希望が集まるとみなした、架空の希望（3〜5件）。毎回同じになる。
create or replace function pg_temp.popular_windows(p_child_number integer, p_window_count integer)
returns integer[] language sql as $$
  select array_agg(x.number order by x.score desc)
  from (
    select
      n as number,
      power(
        (('x' || substr(md5(p_child_number || ':' || n), 1, 6))::bit(24)::integer + 1) / 16777217.0,
        1.0 / (array[1, 2, 4])[(n - 1) % 3 + 1]
      ) as score
    from generate_series(1, p_window_count) as n
    order by score desc
    limit 3 + p_child_number % 3
  ) x
$$;

-- 回答締切を、昨日の17:00（日本時間）に変える。受付を始めた後に締切を迎えた状態にする。
create or replace function pg_temp.close_answers(p_event uuid) returns void language sql as $$
  update public.events
  set answer_deadline =
    ((now() at time zone 'Asia/Tokyo')::date - 1 + time '17:00') at time zone 'Asia/Tokyo'
  where id = p_event
$$;

do $seed$
declare
  v_names constant text[] := array[
    'さくら はるか', 'ひまわり そら', 'すみれ めい', 'たんぽぽ りく', 'つばき ゆい',
    'あおぞら れん', 'こもれび ひな', 'そよかぜ はると', 'ほしぞら みお', 'にじいろ かい',
    'どんぐり あおい', 'もみじ こはる', 'こすもす いつき', 'なのはな つむぎ', 'あじさい みなと',
    'すずらん ほのか', 'かすみ あさひ', 'わかば ゆづき', 'みどりの かなた', 'しらゆき ことね',
    'ゆうやけ だいち', 'こだま さな', 'せせらぎ ゆうと', 'ひだまり えま', 'つきかげ なお'
  ];
  v_today constant date := (now() at time zone 'Asia/Tokyo')::date;
  v_days date[];
  v_owner uuid;
  v_event uuid;
begin
  delete from public.events e where starts_with(e.title, '【デモ】');

  for v_owner in select u.id from auth.users u order by u.id loop
    perform set_config('request.jwt.claims', json_build_object('sub', v_owner)::text, true);

    -- 1. 回答受付中：12人のうち7人が回答済み
    v_event := pg_temp.add_event(
      '【デモ】個人面談（回答受付中）', 'ひよこ組', pg_temp.weekdays(v_today + 10, 3),
      (v_today + 5 + time '17:00') at time zone 'Asia/Tokyo', v_names[1:12]
    );
    perform pg_temp.answer(v_event, n, pg_temp.popular_windows(n, 9)) from generate_series(1, 7) as n;

    -- 2. 締切後：25人のうち23人が回答済み。画面から自動調整を試せる
    v_days := pg_temp.weekdays(v_today + 7, 3);
    v_event := pg_temp.add_event(
      '【デモ】個人面談（締切後・自動調整を試せます）', 'うさぎ組', v_days,
      v_days[1]::timestamp at time zone 'Asia/Tokyo', v_names
    );
    perform pg_temp.answer(v_event, n, pg_temp.popular_windows(n, 9)) from generate_series(1, 23) as n;
    perform pg_temp.close_answers(v_event);

    -- 3. 日程確定：10人。第1希望が1つの時間帯に3人までのため、全員が第1希望になる
    v_days := pg_temp.weekdays(v_today + 3, 2);
    v_event := pg_temp.add_event(
      '【デモ】個人面談（日程確定）', 'きりん組', v_days,
      v_days[1]::timestamp at time zone 'Asia/Tokyo', v_names[1:10]
    );
    perform pg_temp.answer(v_event, n, array[(n - 1) % 6 + 1, n % 6 + 1, (n + 1) % 6 + 1])
    from generate_series(1, 10) as n;
    perform pg_temp.close_answers(v_event);
    perform public.start_adjusting(v_event);
    perform public.save_auto_schedule(
      v_event,
      (select e.schedule_version from public.events e where e.id = v_event),
      (
        select jsonb_agg(jsonb_build_object('child_id', c.child_id, 'slot_id', s.id))
        from (
          select r.child_id, r.window_id,
            row_number() over (partition by r.window_id order by c.registration_order) as number
          from public.response_choices r
          join public.children c on c.id = r.child_id
          where r.event_id = v_event and r.rank = 1
        ) c
        join (
          select s.id, s.window_id,
            row_number() over (partition by s.window_id order by s.starts_at) as number
          from public.slots s where s.event_id = v_event
        ) s using (window_id, number)
      ),
      3
    );
    perform public.confirm_schedule(
      v_event, (select e.schedule_version from public.events e where e.id = v_event)
    );
  end loop;
end
$seed$;

commit;
