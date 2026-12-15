-- 20261217100000_delete_ended_event.sql を元に戻す。
--
-- 実行には事前承認が必要。先に、手動削除を使うアプリの変更を元に戻しておく。
-- 案件のデータには触れない。30日後の自動削除は、そのまま続く。

begin;

drop function public.delete_ended_event(uuid);
drop function private.lock_ended_event(uuid);

commit;
