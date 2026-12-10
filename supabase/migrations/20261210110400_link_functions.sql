-- 先生用のDB関数：個別URL（docs/design.md 6章）

-- 個別URLを発行する。以前のURLは無効になり、未配布に戻る。
-- p_links：[{ "child_id": ..., "token_hash": ... }]
create function public.issue_access_links(p_event_id uuid, p_links jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event(
    p_event_id, array['preparing', 'collecting', 'adjusting', 'confirmed']
  );

  if exists (
    select 1
    from jsonb_to_recordset(p_links) as l (child_id uuid, token_hash text)
    left join public.children c
      on c.id = l.child_id and c.event_id = p_event_id and not c.is_excluded
    where c.id is null
      or l.token_hash is null
      or l.token_hash !~ '^[0-9a-f]{64}$'
  ) or (
    select count(*) <> count(distinct l.child_id)
    from jsonb_to_recordset(p_links) as l (child_id uuid)
  ) then
    raise exception 'invalid_links';
  end if;

  update public.access_links a
  set revoked_at = clock_timestamp()
  from jsonb_to_recordset(p_links) as l (child_id uuid)
  where a.child_id = l.child_id and a.revoked_at is null;

  insert into public.access_links (event_id, child_id, token_hash)
  select p_event_id, l.child_id, l.token_hash
  from jsonb_to_recordset(p_links) as l (child_id uuid, token_hash text);
end
$$;

create function public.set_link_distributed(p_child_id uuid, p_is_distributed boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event_of_child(
    p_child_id, array['preparing', 'collecting', 'adjusting', 'confirmed']
  );
  update public.access_links a
  set distributed_at = case when p_is_distributed then clock_timestamp() end
  where a.child_id = p_child_id and a.revoked_at is null;
  if not found then
    raise exception 'not_found';
  end if;
end
$$;

-- 権限：すべて取り消してから、先生（authenticated）にだけ許可する。
revoke execute on function
  public.issue_access_links(uuid, jsonb),
  public.set_link_distributed(uuid, boolean)
from public, anon, authenticated, service_role;

grant execute on function
  public.issue_access_links(uuid, jsonb),
  public.set_link_distributed(uuid, boolean)
to authenticated;
