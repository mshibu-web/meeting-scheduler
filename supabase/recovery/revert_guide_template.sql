-- 20261213100000_guide_template.sql を元に戻す。
--
-- 実行には事前承認が必要。編集した案内文は失われ、すべての案件が初期の案内文に戻る。
-- 先に、案内文の編集を使うアプリの変更を元に戻しておく。

begin;

drop function public.set_guide_template(uuid, text);
alter table public.events drop column guide_template;

commit;
