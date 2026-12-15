# 自動終了・自動削除の確認手順

期限を過ぎた案件の自動終了と個人情報の削除は、DBの定期実行（pg_cron）が毎日行う。仕組みは [design.md](design.md) の11章・12章を参照。

| 登録名                      | 日本時間 | 内容                                                                |
| --------------------------- | -------- | ------------------------------------------------------------------- |
| `daily-maintenance`         | 3:10     | 期限を過ぎた案件の自動終了と削除（`private.run_daily_maintenance`） |
| `daily-maintenance-history` | 3:30     | 30日より古い実行履歴の削除                                          |

## 初回の実行の確認（2026年12月16日、確認済み）

| 登録名                      | 開始（日本時間） | 結果      |
| --------------------------- | ---------------- | --------- |
| `daily-maintenance`         | 12月16日 3:10:00 | succeeded |
| `daily-maintenance-history` | 12月16日 3:30:00 | succeeded |

登録は2つとも有効で、削除の期限を過ぎた案件は0件だった。このとき案件は1件もなかったため、**予定時刻の実行で実際の案件が削除されることは、まだ確認していない**（処理の内容はSQLテストで確認済み）。

## プロジェクトが停止したとき

Supabaseの無料プランでは、しばらく使わないとプロジェクトが停止し、定期実行も止まる。停止中に削除の期限を迎えた案件は、次のように扱われる。

1. 再開した時点で、期限を過ぎた案件は管理者にも保護者にも見えない（読み取りのたびに期限を確かめるため）。
2. 再開後の最初の定期実行（次の3:10）で、まとめて削除される。停止していた日数や、自動終了の処理が済んでいたかどうかによらない。

停止したままでは削除されない。**個人情報を確実に消すには、プロジェクトを再開する必要がある。**

## 再開した後の確認

接続先が正しいことを確かめ、読み取り専用で実行する。

```bash
# 1. 2つの登録があり、active が true であること
npx supabase db query --remote --read-only "select jobname, schedule, active from cron.job order by jobname"

# 2. 翌日の3:10より後に、最新の実行が succeeded であること
npx supabase db query --remote --read-only "select j.jobname, d.status, d.start_time from cron.job_run_details d join cron.job j using (jobid) order by d.start_time desc limit 5"

# 3. 削除の期限を過ぎた案件が残っていないこと（0件）
npx supabase db query --remote --read-only "select count(*) from public.events where purge_at <= now()"
```

- 1の登録がなければ、承認を得て `supabase/migrations/20261216100000_daily_maintenance_cron.sql` の登録の部分をもう一度実行する（同じ名前の登録は上書きされるため、二重にはならない）。
- 2が成功でも3が0件でなければ、その案件の処理だけが失敗している。DBのログの `run_daily_maintenance failed` の行に、案件のIDとエラーの種類が出る（氏名は出ない）。次の日にもう一度試みる。
