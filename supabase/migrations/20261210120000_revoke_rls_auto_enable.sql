-- Supabaseが用意した rls_auto_enable() を、APIから呼び出せないようにする。
-- 新しいテーブルのRLSを自動で有効にする仕組み（イベントトリガー ensure_rls）は、
-- 実行権限に関係なく動くため、この変更の影響を受けない。

do $$
begin
  -- Supabaseの設定によっては存在しない。
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable()
      from public, anon, authenticated, service_role;
  end if;
end
$$;
