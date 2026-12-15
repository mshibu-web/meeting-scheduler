-- 20261216100000_daily_maintenance_cron.sql を元に戻す。
--
-- 実行には事前承認が必要。定期実行をやめると、期限を過ぎた案件は見られないままDBに残り、削除されない。
-- 案件のデータには触れない。pg_cron をほかの目的で使い始めた場合は、拡張機能の削除を行わない。

begin;

do $$
begin
  if exists (
    select 1 from cron.job j
    where j.jobname is null or j.jobname not in ('daily-maintenance', 'daily-maintenance-history')
  ) then
    raise exception 'other_cron_jobs_exist';
  end if;
end
$$;

select cron.unschedule(j.jobname) from cron.job j;
drop extension pg_cron;

commit;
