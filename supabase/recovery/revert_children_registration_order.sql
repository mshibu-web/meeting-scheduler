-- 20261212100000_children_registration_order.sql を元に戻す。
--
-- 実行には事前承認が必要。園児のデータは残るが、登録順は分からなくなる。
-- 先に、登録順で並べるアプリの変更を元に戻しておく。

begin;

alter table public.children drop column registration_order;

commit;
