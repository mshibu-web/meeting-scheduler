# Meeting Scheduler（仮称）

保育園・幼稚園・学校向けの面談日程自動調整システムです。
要件は [requirements.md](./requirements.md) を参照してください。

> 開発中（MVP）。公開デモ・本番利用には未対応です。

## 技術構成

| 分類               | 採用技術                                                  |
| ------------------ | --------------------------------------------------------- |
| フレームワーク     | Next.js 16（App Router）                                  |
| 言語               | TypeScript（strict）                                      |
| UI                 | React 19 / Tailwind CSS 4                                 |
| DB・認証           | Supabase（PostgreSQL / Auth）、supabase-js、@supabase/ssr |
| 入力値検証         | Zod 4                                                     |
| テスト             | Vitest（単体・結合）/ Playwright（E2E）                   |
| Lint・フォーマット | ESLint / Prettier                                         |

## 動作環境

- Node.js 24 以上（開発は Node.js 26 LTS で確認）
- npm

## セットアップ

```bash
npm install
cp .env.example .env.local   # 値を設定する
npx playwright install chromium   # E2Eテストを実行する場合のみ
npm run dev
```

http://localhost:3000 を開きます。

## 主なコマンド

| コマンド                          | 内容                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                     | 開発サーバーを起動                                              |
| `npm run build`                   | 本番ビルド                                                      |
| `npm run typecheck`               | 型チェック                                                      |
| `npm run lint`                    | ESLint                                                          |
| `npm run format` / `format:check` | Prettier で整形／整形チェック                                   |
| `npm test`                        | Vitest（単体・結合テスト）                                      |
| `npm run test:coverage`           | カバレッジ付きテスト                                            |
| `npm run test:e2e`                | Playwright（E2Eテスト）                                         |
| `npm run db:types`                | 接続中のSupabaseからDBの型を生成（要 `supabase login`・`link`） |
| `npm run check`                   | 型チェック・Lint・整形チェック・テストをまとめて実行            |

## 環境変数

`.env.example` を参照してください。`.env.local` などの実際の値は Git に含めません。
`SUPABASE_SECRET_KEY` はサーバー側でのみ使用し、ブラウザに渡しません。
