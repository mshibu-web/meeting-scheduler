-- 先生用のDB関数：園児名簿（docs/design.md 5章）

create function public.add_children(p_event_id uuid, p_names text[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform private.lock_event(p_event_id, array['preparing', 'collecting', 'adjusting']);
  if (select count(*) from public.children c where c.event_id = p_event_id)
    + coalesce(cardinality(p_names), 0) > 100
  then
    raise exception 'too_many_children';
  end if;
  foreach v_name in array coalesce(p_names, '{}') loop
    perform private.assert_valid_name(v_name);
    insert into public.children (event_id, name) values (p_event_id, btrim(v_name));
  end loop;
  perform private.bump_schedule_version(p_event_id);
end
$$;

-- 誤字の修正。受付開始後もできる。
create function public.rename_child(p_child_id uuid, p_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event_of_child(
    p_child_id, array['preparing', 'collecting', 'adjusting', 'confirmed']
  );
  perform private.assert_valid_name(p_name);
  update public.children c set name = btrim(p_name) where c.id = p_child_id;
end
$$;

-- 園児の削除は準備中に限る。受付開始後は「対象外」にする。
create function public.delete_child(p_child_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event_of_child(p_child_id, array['preparing']);
  delete from public.children c where c.id = p_child_id;
end
$$;

-- 対象外にした園児の割り当ては取り消す。回答は残す。
create function public.set_child_excluded(p_child_id uuid, p_is_excluded boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.lock_event_of_child(
    p_child_id, array['preparing', 'collecting', 'adjusting']
  );
  update public.children c set is_excluded = (p_is_excluded is true) where c.id = p_child_id;
  if p_is_excluded then
    delete from public.assignments a where a.child_id = p_child_id;
  end if;
  perform private.bump_schedule_version(v_event.id);
end
$$;

-- 権限：すべて取り消してから、先生（authenticated）にだけ許可する。
revoke execute on function
  public.add_children(uuid, text[]),
  public.rename_child(uuid, text),
  public.delete_child(uuid),
  public.set_child_excluded(uuid, boolean)
from public, anon, authenticated, service_role;

grant execute on function
  public.add_children(uuid, text[]),
  public.rename_child(uuid, text),
  public.delete_child(uuid),
  public.set_child_excluded(uuid, boolean)
to authenticated;
