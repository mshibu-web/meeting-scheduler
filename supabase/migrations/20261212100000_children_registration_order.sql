-- 名簿を、登録した順（貼り付けた順）に表示するための番号（docs/design.md 8章「名簿」）
--
-- created_at は1回の一括登録の中ですべて同じ時刻になり、順番が分からないため。
-- 番号は増える一方で、削除しても詰めない。追加する前からある園児には、任意の順で番号が付く。
--
-- 元に戻すSQL：supabase/recovery/revert_children_registration_order.sql

alter table public.children
  add column registration_order bigint generated always as identity;
