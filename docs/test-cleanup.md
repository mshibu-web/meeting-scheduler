# テスト案件の削除（開発用DB専用）

受付開始後の案件は、アプリの削除機能では消せない。この決まりは変えず、E2Eテストの後始末のためだけの関数 `delete_test_event` を、**開発用DB（`meeting-scheduler-dev`）にだけ**置く。

## 削除できる条件

次のすべてをDBの中で確認し、1つでも違えば削除しない（理由は区別せず `not_found`）。

1. 操作者が、登録済みのテスト用アカウント2つのどちらかである。
2. 案件の所有者が、操作者本人である。
3. 案件名が、渡された印 `[TEST:実行ID]` で始まる。印は形式も確認する。
4. 案件IDを1件ずつ指定する。

関数の呼び出し自体は、ログイン済みの全員に許可されている（Supabaseでは、アカウントごとに許可を分けられないため）。テスト用以外のアカウントが呼ぶと、1の条件で拒否される。未ログインと保護者用の権限では、呼び出すこともできない。

## ファイル

| ファイル                                  | 役割                                                           |
| ----------------------------------------- | -------------------------------------------------------------- |
| `supabase/dev/install.sql`                | 設置。登録用テーブル `test_support.test_admins` と関数を作る   |
| `supabase/dev/uninstall.sql`              | 撤去。案件やアカウントには触れない                             |
| `supabase/dev/delete-test-event.test.sql` | 削除の条件のテスト。最後に必ず取り消す                         |
| `supabase/dev/isolation.test.ts`          | マイグレーションとアプリに混入していないか（`npm test`で実行） |
| `scripts/dev-cleanup.mjs`                 | 接続先を確認してから、上のSQLを実行する                        |

公開用のDBに適用されないよう、`supabase/migrations/` には置かない。

## 手順

クラウドDBを変更するため、**`--apply` を付けた実行には、そのつど事前承認が必要**。付けなければ、接続先の確認だけを行う。先に [sql-testing.md](sql-testing.md) の手順で、PC内のテストを成功させる。

```bash
node scripts/dev-cleanup.mjs install --apply     # 設置
node scripts/dev-cleanup.mjs test --apply        # 設置後のテスト（最後に取り消す）
node scripts/dev-cleanup.mjs uninstall --apply   # 撤去
```

- 設置は、テスト用アカウントがちょうど2つなければ中止される。2回目の設置も中止される。
- 撤去は、テスト案件が残っている場合と、想定外のものが含まれる場合に中止される。
- 設置中にクラウドで `database.test.sql` を実行すると、関数の一覧が違うため失敗する。先に撤去し、テストの後に設置し直してテストする（順番は [sql-testing.md](sql-testing.md) の「クラウドの開発用DBでの実行」）。
- マイグレーションでテーブルや関数の形が変わったら、`delete-test-event.test.sql` もPC内のテストで新しい形に合わせてから、設置し直す。
