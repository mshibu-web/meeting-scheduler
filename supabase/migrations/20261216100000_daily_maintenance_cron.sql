-- 自動終了・個人情報の自動削除を、毎日の定期実行（pg_cron）に登録する（工程9、docs/design.md 11章・12章）。
--
-- 時刻は世界標準時。18:10 は日本時間の翌日 3:10。
-- 処理は「前回の実行からの差分」ではなく「その時点で期限を過ぎている案件すべて」を対象にする。
-- プロジェクトの停止などで実行できなかった日があっても、再開後の最初の実行でまとめて処理する。
--
-- 同じ名前で登録し直すと上書きされるため、二重には登録されない。
-- 元に戻すには supabase/recovery/revert_daily_maintenance_cron.sql を使う。

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'daily-maintenance',
  '10 18 * * *',
  'select private.run_daily_maintenance()'
);

-- 実行履歴は自動では消えないため、30日より古いものを消す。失敗しても上の処理に影響しないよう、分けて登録する。
select cron.schedule(
  'daily-maintenance-history',
  '30 18 * * *',
  $$delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '30 days'$$
);
