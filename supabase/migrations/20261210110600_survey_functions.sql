-- 保護者用のDB関数：閲覧・回答送信（docs/design.md 5章・6章・9章）
--
-- Next.js のサーバーが秘密キー（service_role）で呼び出す。実行できるのはこの2つだけ。
-- トークンそのものは受け取らず、ハッシュだけを受け取る。

-- 現在利用できる個別URLを探す。利用できなければ、理由を区別せず0行を返す。
create function private.find_available_link(p_token_hash text, p_now timestamptz)
returns table (link_id uuid, child_id uuid, event_id uuid)
language sql stable
set search_path = ''
as $$
  select l.id, l.child_id, l.event_id
  from public.access_links l
  join public.children c on c.id = l.child_id
  join public.events e on e.id = l.event_id
  where l.token_hash = p_token_hash
    and l.revoked_at is null
    and not c.is_excluded
    and e.status in ('collecting', 'adjusting', 'confirmed')
    and private.get_ended_at(e.ended_at, e.auto_end_at, p_now) is null
$$;

-- 回答を受け付けているか。
create function private.is_answer_open(p_event public.events, p_now timestamptz)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_event.status = 'collecting'
    and not private.has_reached(p_event.answer_deadline, p_now)
$$;

-- 画面の表示に必要な、その園児の情報だけを返す。利用できないURLなら null
create function public.get_survey(p_token_hash text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_link record;
  v_event public.events;
  v_is_open boolean;
begin
  select * into v_link from private.find_available_link(p_token_hash, now());
  if not found then
    return null;
  end if;

  select e.* into v_event from public.events e where e.id = v_link.event_id;
  v_is_open := private.is_answer_open(v_event, now());

  return jsonb_build_object(
    'link_id', v_link.link_id,
    'child_name', (select c.name from public.children c where c.id = v_link.child_id),
    'title', v_event.title,
    'class_name', v_event.class_name,
    'view', case
      when v_event.status = 'confirmed' then 'confirmed'
      when v_is_open then 'open'
      else 'closed'
    end,
    'answer_deadline', v_event.answer_deadline,
    'max_choices', v_event.max_choices,
    'required_choices', v_event.required_choices,
    -- 選べる枠は、受付中だけ返す。
    'slots', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', s.id, 'starts_at', s.starts_at, 'ends_at', s.ends_at)
          order by s.starts_at
        ),
        '[]'
      )
      from public.slots s
      where v_is_open and s.event_id = v_event.id
    ),
    -- 第1希望から順に並べる。未回答なら空
    'choices', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('slot_id', s.id, 'starts_at', s.starts_at, 'ends_at', s.ends_at)
          order by r.rank
        ),
        '[]'
      )
      from public.response_choices r
      join public.slots s on s.id = r.slot_id
      where r.child_id = v_link.child_id
    ),
    -- 確定前の割り当ては見せない。
    'meeting', (
      select jsonb_build_object('starts_at', s.starts_at, 'ends_at', s.ends_at)
      from public.assignments a
      join public.slots s on s.id = a.slot_id
      where v_event.status = 'confirmed' and a.child_id = v_link.child_id
    )
  );
end
$$;

-- 回答を保存する。前の回答があれば、まるごと置き換える。
-- p_slot_ids：第1希望から順に並べた枠のID
create function public.submit_response(p_token_hash text, p_slot_ids uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_link record;
  v_now timestamptz;
  v_count integer := coalesce(cardinality(p_slot_ids), 0);
begin
  select e.* into v_event
  from public.events e
  where e.id = (select l.event_id from public.access_links l where l.token_hash = p_token_hash)
  for update;

  -- ロックを待つ間に、再発行・締切・終了が起きていないかを確認する。
  v_now := clock_timestamp();
  select * into v_link from private.find_available_link(p_token_hash, v_now);
  if not found then
    raise exception 'link_unavailable';
  end if;
  if not private.is_answer_open(v_event, v_now) then
    raise exception 'deadline_passed';
  end if;

  if v_count not between v_event.required_choices and v_event.max_choices then
    raise exception 'invalid_choice_count';
  end if;
  -- 件数が合わなければ、重複・他の案件の枠・存在しない枠のいずれかが含まれる。
  if v_count <> (
    select count(*)
    from public.slots s
    where s.event_id = v_event.id and s.id = any (p_slot_ids)
  ) then
    raise exception 'invalid_choices';
  end if;

  insert into public.responses (child_id, event_id)
  values (v_link.child_id, v_event.id)
  on conflict (child_id) do update set updated_at = v_now;

  delete from public.response_choices r where r.child_id = v_link.child_id;
  insert into public.response_choices (child_id, rank, event_id, slot_id)
  select v_link.child_id, c.rank, v_event.id, c.slot_id
  from unnest(p_slot_ids) with ordinality as c (slot_id, rank);
end
$$;

------------------------------------------------------------------------------
-- 権限：すべて取り消してから、保護者処理のサーバー（service_role）にだけ許可する。
------------------------------------------------------------------------------

revoke execute on function
  public.get_survey(text),
  public.submit_response(text, uuid[])
from public, anon, authenticated, service_role;

grant execute on function
  public.get_survey(text),
  public.submit_response(text, uuid[])
to service_role;
