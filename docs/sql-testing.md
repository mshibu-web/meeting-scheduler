# SQLテストの手順（PGlite）

`supabase/migrations/` のSQLを、クラウドDBに触れずに確かめる手順。SQLを追加・変更したときは、クラウドへの適用前に実行する。

PGliteは、PC内だけで動く無料のPostgreSQL。**プロジェクトの依存関係には追加せず**、一時フォルダで使う。

## 使用したもの

| 項目       | 内容                                                        |
| ---------- | ----------------------------------------------------------- |
| パッケージ | `@electric-sql/pglite` **0.3.16**（公式、Apache-2.0、無料） |
| PostgreSQL | **17.5**（クラウドのSupabaseと同じ17系）                    |
| Node.js    | 24以上（確認時は26.13.1）                                   |
| 確認日     | 2026年12月10日                                              |

新しい版のPGliteはPostgreSQLの版が異なる（0.6.3は19.0）。**0.3.16を指定して**使う。

## 手順（Git Bash）

```bash
# 1. プロジェクトの外に、空の一時フォルダを作る
PROJECT=C:/dev/meeting-scheduler
WORK=$(mktemp -d)
cd "$WORK"

# 2. PGliteを入れる（インストール時のスクリプトは実行しない）
npm init -y
npm install --ignore-scripts @electric-sql/pglite@0.3.16
npm audit signatures        # 公式の署名を確認する

# 3. 実行用のファイルをコピーして実行する
cp "$PROJECT"/supabase/tests/*.mjs .
node run-pglite.mjs "$PROJECT"

# 4. 片付ける
cd "$PROJECT"
rm -rf "$WORK"
```

すべての行が「成功」なら合格。失敗すると、そのファイル名と理由を表示して止まる。

## 実行される内容

1. Supabaseの初期状態を再現する（下記）。
2. `supabase/migrations/` を番号順に適用する。
3. テスト環境だと宣言し、次のテストを実行する。どちらも最後に取り消す。
   - `database.test.sql`：権限、状態遷移、中止、期限、自動削除、定期実行の登録、長く停止した後の再開、終了後の手動削除
   - `parity.test.sql`：アプリ側（`src/domain/parity.test.ts`）との判定の一致
4. 開発用DB専用の削除関数（[test-cleanup.md](test-cleanup.md)）を設置・テスト・撤去し、元の状態に戻ることと、3のテストが再び成功することを確かめる。
5. テストのデータが残っていないことを確かめる。

宣言（`meeting_scheduler.test_environment`）がない場合と、テスト用以外の面談案件がある場合は、テストは何もせずに中止する。

## Supabase固有機能の再現方法

`run-pglite.mjs` の `SUPABASE_SETUP` で、次を簡易的に作る。

| Supabaseの機能                      | 再現方法                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------- |
| ロール（anon など）                 | 同じ名前のロールを作る。`service_role` はRLSを素通りする設定にする         |
| テーブル・関数の緩い初期権限        | 初期状態で全ロールに許可し、マイグレーションによる取り消しの漏れを見つける |
| 管理者のアカウント（`auth.users`）  | IDだけのテーブル                                                           |
| ログイン中の利用者（`auth.uid()`）  | テストが設定した値（`request.jwt.claims`）を読む関数                       |
| `extensions` スキーマ、`btree_gist` | 空のスキーマを作り、PGlite付属の拡張機能を使う                             |
| RLSの自動有効化（`ensure_rls`）     | 同じ名前の関数とイベントトリガーを簡略化して作る                           |

## 制約（PGliteでは確認できないこと）

- 最上位の権限で動くため、Supabaseの `postgres` ロールで適用できるかは分からない。
- 本物の `ensure_rls`・`auth.users`、`supabase db advisors` の診断は再現していない。
- 本物のログイン証・秘密キー、API（PostgREST）経由の動作は確認できない。
- デモ用の架空データ（`supabase/demo/seed.sql`）も、入れ直しを含めて確かめる。
- 接続が1つだけのため、同時操作は確認できない。手動削除と自動終了・自動削除の同時実行は、処理の途中で先を越された状態だけを再現し、本当の同時実行は開発用DBで確かめる（下の「同時実行の確認」）。
- pg_cron がないため、`run-pglite.mjs` が同じ形の表と登録の関数（`CRON_STUB`）で代える。登録の内容と命令の結果は確かめられるが、決まった時刻に動くことは確認できない。`revert_daily_maintenance_cron.sql` も確認できない。

## クラウドの開発用DBでの実行

PGliteで成功した後、マイグレーションを適用したときに行う。**適用とテストの実行には事前承認が必要**。

開発用DBには、E2Eテストの後始末用の関数 `delete_test_event`（[test-cleanup.md](test-cleanup.md)）が設置されている。設置中は `database.test.sql` の「実行できる関数」の照合が失敗するため、**撤去 → テスト → 設置し直し → 削除用関数のテスト** の順に行う。承認を求めるときは、撤去と設置し直しも含めて1つの手順として示す。

| 順番 | 内容                                 | コマンド                                         |
| ---- | ------------------------------------ | ------------------------------------------------ |
| 1    | 実行前の確認（下記）                 | 読み取りのみ                                     |
| 2    | 削除用関数の撤去（設置中の場合）     | `node scripts/dev-cleanup.mjs uninstall --apply` |
| 3    | テストの実行（下記）                 |                                                  |
| 4    | 削除用関数の設置し直し               | `node scripts/dev-cleanup.mjs install --apply`   |
| 5    | 削除用関数のテスト（最後に取り消す） | `node scripts/dev-cleanup.mjs test --apply`      |
| 6    | 実行後の確認（下記）                 | 読み取りのみ                                     |

撤去は、テスト案件が残っていると中止される。先にテスト案件を片付けておく（面談案件が0件であることは、テストの条件でもある）。

### 1. 実行前の確認

次のすべてを満たさなければ実行しない。

- 接続先が `meeting-scheduler-dev` である（CLIの `Target:` に表示される。開発用DBにも `production` と付く）。
- 面談案件が0件である。1件でもあれば、テストは自動で中止される。

```bash
cd C:/dev/meeting-scheduler
npx supabase db query --remote --read-only "select (select count(*) from public.events) as events, (select count(*) from auth.users) as users, to_regprocedure('public.delete_test_event(uuid,text)') is not null as cleanup_installed"
```

`users`（管理者のアカウント数）を控えておく。`cleanup_installed` が `true` なら、削除用関数が設置中のため、テストの前に撤去する。

### 2. テストの実行

テスト用のSQLは、環境の宣言がないと中止される。宣言と、最後まで実行されたことを示す行を加えた一時ファイルを作って実行する。**元のファイルに宣言を書き込まない**（誤って実行したときの安全策のため）。

```bash
WORK=$(cygpath -m "$(mktemp -d)")
for name in database parity; do
  sed -e "0,/^begin;$/s//begin;\nset local meeting_scheduler.test_environment = 'on';/" \
      -e "s/^rollback;$/rollback;\nselect '$name: 最後まで到達' as result;/" \
      "supabase/tests/$name.test.sql" > "$WORK/$name.sql"
  npx supabase db query --remote --yes -f "$WORK/$name.sql"
done
rm -rf "$WORK"
```

2つとも `最後まで到達` と表示されれば合格。エラーの場合は、すべて自動で取り消される。

### 3. 同時実行の確認

手動削除と自動終了・自動削除を、2つの接続から同時に実行する。**テスト用の案件を一時的に作るため、事前承認が必要**。案件が0件で、削除用関数が設置されている（テスト用アカウントの登録を使う）ときに実行する。

```bash
node scripts/dev-concurrency.mjs           # 接続先の確認だけ
node scripts/dev-concurrency.mjs --apply   # 実行
```

先の処理が行をロックしたまま待つ間に後の処理を始め、後の処理が待たされたこと、結果が期待どおりであること、ほかの案件が残ることを確かめる。4つの組み合わせがすべて「成功」なら合格。作った案件は、失敗しても最後に削除する。

### 4. 実行後の確認

1のコマンドをもう一度実行し、`events` が0件、`users` が控えた数と同じで、`cleanup_installed` が `true`（設置し直した）であることを確かめる。

パスワード、接続URL、APIキーを、コマンドや記録に書かない。

確認する時期は `docs/design.md` 13章の「SQLの検証状況」を参照。
