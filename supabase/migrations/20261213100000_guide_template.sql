-- 案内文の編集（requirements.md 3.7、docs/design.md 6章「案内文の編集」）
--
-- 保存するのは差し込み項目（{URL}・{園児名}・{回答期限}・{面談名}）を含む文だけで、
-- 実際の個別URL（トークン）は保存しない。null は初期の案内文を使う。
--
-- 元に戻すSQL：supabase/recovery/revert_guide_template.sql

alter table public.events
  add column guide_template text check (
    char_length(guide_template) between 1 and 1000
    and strpos(guide_template, '{URL}') > 0
  );

-- 案内文を保存する。p_template を省略する（null）と、初期の案内文に戻す。
create function public.set_guide_template(p_event_id uuid, p_template text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.lock_event(
    p_event_id, array['preparing', 'collecting', 'adjusting', 'confirmed']
  );
  -- 長さ・{URL} の有無・使えない差し込み項目（画面の検査と同じ条件）
  if p_template is not null and (
    char_length(p_template) not between 1 and 1000
    or strpos(p_template, '{URL}') = 0
    or regexp_replace(p_template, '\{(URL|園児名|回答期限|面談名)\}', '', 'g') ~ '\{[^{}\n]*\}'
  ) then
    raise exception 'invalid_guide_template';
  end if;
  update public.events e set guide_template = p_template where e.id = p_event_id;
end
$$;

-- 権限：すべて取り消してから、管理者（authenticated）にだけ許可する。
revoke execute on function public.set_guide_template(uuid, text)
from public, anon, authenticated, service_role;

grant execute on function public.set_guide_template(uuid, text) to authenticated;
