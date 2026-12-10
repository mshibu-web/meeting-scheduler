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
cp "$PROJECT/supabase/tests/run-pglite.mjs" .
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
   - `database.test.sql`：権限、状態遷移、中止、期限、自動削除
   - `parity.test.sql`：アプリ側（`src/domain/parity.test.ts`）との判定の一致
4. テストのデータが残っていないことを確かめる。

宣言（`meeting_scheduler.test_environment`）がない場合と、テスト用以外の面談案件がある場合は、テストは何もせずに中止する。

## Supabase固有機能の再現方法

`run-pglite.mjs` の `SUPABASE_SETUP` で、次を簡易的に作る。

| Supabaseの機能                      | 再現方法                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------- |
| ロール（anon など）                 | 同じ名前のロールを作る。`service_role` はRLSを素通りする設定にする         |
| テーブル・関数の緩い初期権限        | 初期状態で全ロールに許可し、マイグレーションによる取り消しの漏れを見つける |
| 先生のアカウント（`auth.users`）    | IDだけのテーブル                                                           |
| ログイン中の利用者（`auth.uid()`）  | テストが設定した値（`request.jwt.claims`）を読む関数                       |
| `extensions` スキーマ、`btree_gist` | 空のスキーマを作り、PGlite付属の拡張機能を使う                             |

## 制約（PGliteでは確認できないこと）

- 最上位の権限で動くため、Supabaseの `postgres` ロールで適用できるかは分からない。
- `ensure_rls` などのSupabase独自の仕組み、本物の `auth.users`、`supabase db advisors` の診断は再現していない。
- 本物のログイン証・秘密キー、API（PostgREST）経由の動作は確認できない。
- 接続が1つだけのため、同時操作は確認できない。
- pg_cron による定期実行は確認できない。

確認する時期は `docs/design.md` 13章の「SQLの検証状況」を参照。
