# テスト用アカウントの作成手順

テスト専用の管理者アカウント2つを開発用DB（`meeting-scheduler-dev`）に作り、認証情報を `.env.test.local` に保存する。秘密情報を扱うため、**ユーザーが自分のPowerShellで実行する**（Claudeは実行しない）。

## 実行

```powershell
cd C:\dev\meeting-scheduler
node --env-file=.env.local scripts/create-test-accounts.mjs
```

「完了しました。」と表示されれば成功。Supabaseの管理画面の **Authentication → Users** で、アカウントが3件あることを確認する。

`.env.test.local` は、エディタやAIツールで開かない。

## 中止された場合

| 表示                                              | 対応                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------- |
| 接続先が meeting-scheduler-dev だと確認できません | `.env.local` の接続先を確認する。何も作られていない                  |
| APIキーが未設定か、種類が違います                 | `.env.local` のキーを確認する。何も作られていない                    |
| 作成できませんでした                              | 認証情報は保存済み。下の「再開」を行う                               |
| すでにあります・すでにあるため中止                | 何も変更されていない。前回の実行が途中で止まった場合は「再開」を行う |
| その他                                            | 表示された文言を伝えて相談する                                       |

### 再開

```powershell
node --env-file=.env.local scripts/create-test-accounts.mjs --resume
```

保存済みのパスワードを使い、まだないアカウントだけを作る。すでにあるアカウントは、ログインできることを確認するだけで変更しない。何度実行してもよい。

## スクリプトのテスト

クラウドには接続せず、PC内の偽サーバーとダミーの値で確認する。

```bash
node --test scripts/
```
