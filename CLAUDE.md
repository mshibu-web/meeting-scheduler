# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## プロジェクト概要

保育園・幼稚園・学校向けの面談日程自動調整システム（MVP開発中）。
要件の正は `requirements.md`、設計の正は `docs/design.md`。必要な節だけを参照し、未確定事項（9章）は勝手に確定せず、提案して承認を得る。

設計は承認済み。`docs/design.md` 14章の工程順に実装する。設計を変える場合は理由と影響範囲を説明して承認を得る。

## コマンド

```bash
npm run dev            # 開発サーバー（http://localhost:3000）
npm run build          # 本番ビルド
npm run typecheck      # next typegen && tsc --noEmit（LayoutProps 等の生成型が必要なため typegen を先に実行）
npm run lint           # ESLint（lint:fix で自動修正）
npm run format         # Prettier で整形（format:check でチェックのみ）
npm test               # Vitest を1回実行（test:watch / test:coverage）
npm run test:e2e       # Playwright（dev サーバーを自動起動。PC・スマホの2プロジェクト）
npm run check          # typecheck + lint + format:check + test
npm run holidays:update  # 内閣府の祝日データを取り込み直す（毎年2月以降。docs/design.md 8章「祝日データ」）
node --test scripts/   # scripts/ のテスト（Vitest の対象外）

npx vitest run src/path/to/file.test.ts      # 単一ファイル
npx vitest run -t "テスト名"                  # 名前で絞り込み
npx playwright test e2e/top.spec.ts --project=desktop-chromium
```

- 単体・結合テストは `src/**/*.test.ts(x)` に配置（Vitest、環境は node）。E2E は `e2e/` に配置。
- マイグレーションと SQL テスト（`supabase/tests/`）は、クラウドへの適用前に `docs/sql-testing.md` の手順で PC 内で確認する。
- Playwright のブラウザは未導入なら `npx playwright install chromium`。

## 技術構成と互換性の注意

- Next.js 16（App Router、`src/` 配下、`@/*` → `src/*`）/ React 19 / TypeScript strict / Tailwind CSS 4（CSS ベース設定、`tailwind.config` はない）。
- `next.config.ts` で `cacheComponents` が有効。Next.js 16 の API は学習データと異なる場合があるため、`node_modules/next/dist/docs/` を確認してから書く。
- DB アクセスは supabase-js ＋ 自動生成した型（ORM 不使用）。SSR の認証は `@supabase/ssr`。マイグレーションは Supabase CLI（`supabase/` 配下）。ローカル開発で Docker は使わず、クラウドの開発用プロジェクトに接続する。
- 入力値検証は Zod 4（v3 と API が異なる箇所がある）。
- TypeScript は 5.x に固定する（`eslint-config-next` / `typescript-eslint` が `<6.1` までしか対応していないため）。ESLint 10 では一部プラグインの peer 警告が出るが、動作確認済み。
- 改行コードは LF（`.gitattributes` で固定、Prettier と一致）。

## Hooks・権限設定（`.claude/settings.json`）

- **PostToolUse**（Edit・Write の後）: 編集したファイルだけを Prettier で自動整形する（`.claude/hooks/format-edited-file.mjs`）。対応外の形式、ignore 対象、環境変数ファイルは整形しない。整形しても Lint・型チェック・テストは別途必要。
- **PreToolUse**: `.env`・`.env.local` などへの Edit・Write と、それらを書き換える Bash・PowerShell コマンドをブロックする（`.claude/hooks/protect-env-files.mjs`）。`.env.example` は編集できる。ブロックされたら回避策を探さず、値の設定はユーザーに依頼する。
- シェルコマンドの判定は簡易的で、`.env` 系のファイル名と書き込み系の操作（`>`・`rm` など）が同じコマンドにあると拒否される。誤検知した場合はコマンドを分ける（`.env` に触れるコミットメッセージはファイルに書いて `git commit -F` で渡す）。
- **permissions.deny**: `.env`・`.env.local`・`.env.*.local`・`.env.production` などの読み取りを拒否する（Read・Grep・`cat` などの単純なシェル読み取りに効く）。`.env.example` は読める。deny は allow より優先されるため、対象は除外指定ではなく個別に列挙している。新しい種類の env ファイルを使う場合はここに追加する。
- フォルダ単位の検索（`grep -r` など）やスクリプト経由（`node -e` など）の読み取りは防げない。`.env` 系ファイルの中身を表示・検索・出力する操作は行わない。必要な値はユーザーに確認する。
- フックのスクリプトは Node.js だけで動かし、依存は project の `prettier` のみ。秘密情報が出ないよう、出力にはファイル名だけを含める。

## コード品質・保守性

- 単一責任の原則を意識し、1つのファイルや関数に複数の役割を詰め込みすぎない。
- UI・業務ロジック・認証認可・DB 処理・入力検証を分離する。
- 日程調整アルゴリズムは外部ライブラリを使わず自前で実装し、UI や DB から独立した純粋な関数として単体テストできるようにする。
- 重複コードは必要に応じて共通化する。
- 過剰な抽象化や不要なライブラリの導入を避け、シンプルで理解しやすい設計を優先する。
- 将来の機能追加は考慮するが、MVP に不要な機能（兄弟姉妹調整・クラスを横断した調整・職員別の権限など）は先回りして実装しない。

## リファクタリング

- 各機能の実装後に、コードの複雑化・重複・責務の混在がないか確認する。
- 必要に応じて小規模なリファクタリングを行う。リファクタリングでは既存の仕様や動作を変えない。
- 大規模な構造変更は、理由と影響範囲を説明して承認を得る。

## テスト・品質管理

- 機能単位で実装・テスト・修正・コミットを行う。
- 正常系だけでなく、異常系・境界値・セキュリティも確認する（観点は requirements.md 8章）。
- 変更後は、変更内容に応じた品質チェック（`npm run check`、必要に応じて `npm run build` / `npm run test:e2e`）を実行する。
- エラーや警告を、ルールの無効化や `eslint-disable`・`@ts-ignore`・`any` などで安易に解消しない。

## 設計上の必須ルール（requirements.md より）

- **調整ルール（F08）**: ①1枠1人 ②保護者が希望した時間帯（希望時間帯。60分・30分単位）の外へは自動割り当てしない。面談は時間帯の中に収め、同じ時間帯の枠は同じ希望順位 ③割り当て人数を最大化 ④希望順位の合計を最小化 ⑤同点なら回答した希望の件数が多い園児を優先（③④を悪くしない） ⑥同等解はシード付きの再現可能な抽選で決める。回答日時・登録順・ID 順で優先しない。シードは案件ごとに固定し（調整開始時にDBで1回だけ生成）、結果とともに保存する。入力順を入れ替えても同じシードなら同じ結果になることをテストする。
- **日時**: タイムゾーン付きで保存する。表示・締切判定・枠生成・自動終了・削除の日付計算は Asia/Tokyo を基準とし、サーバーは UTC で動く前提で実装する。
- **保護者アクセス**: 個別トークンは暗号学的乱数で生成し、DB にはハッシュのみ保存する。個別 URL は `/s#トークン` とし、画面側で取り出して POST の本文で照合し、HttpOnly・Secure・SameSite の Cookie に交換する。トークンを URL やログに残さない。この方式に問題が出ても、勝手に変えず相談する。`Referrer-Policy: no-referrer` は `next.config.ts` の `headers()` でサイト全体に設定する。利用不可の画面は理由を推測されない共通文言にする。
- **DB**: 全テーブルで RLS を有効にし、anon からの直接アクセスはすべて拒否する。保護者向けの処理はトークン検証後にサーバー側でのみ実行する。1施設＝1管理者アカウントとし、管理者の読み取りは RLS で自分の案件だけに限る（施設間のデータ分離）。**書き込みは DB 関数のみ**とし、関数は最初に案件の行をロックして所有者・状態・期限を検査する。枠の重複・希望の重複・重複送信は DB の一意制約でも防ぐ。
- **期限の検証**: 締切・URL 有効期限・個人情報の保存期限は、すべての読み取り時にサーバー側で検証する（Supabase Free の休止で pg_cron が遅れても、期限切れの個人情報を返さない）。
- **環境変数**: `SUPABASE_SECRET_KEY` はサーバー側でのみ使用する。ブラウザに出してよいのは `NEXT_PUBLIC_` 接頭辞の値だけ。個人情報や個別 URL をログに出さない。

## 開発時のコミュニケーション

- 報告や説明は日本語で行う。
- 承認済みの範囲内の作業は、細かな確認を繰り返さずに進める。
- 新しい技術や仕組みを導入する際は、目的と採用理由を初心者にも分かりやすく説明する。
- 作業完了時は、変更内容・テスト結果・残課題を簡潔に報告する。

### 承認が必要な操作

- クラウド DB への変更の適用（マイグレーションなど）
- 外部公開（GitHub リポジトリの公開・push、デモ URL の公開）
- 有料プランや従量課金が発生する設定
- 要件の変更、大きな技術の変更、大規模な構造変更
- 新しい依存パッケージの追加（承認済みの技術構成に含まれないもの）

公開する成果物では架空のデータのみを使用する。

## UI

- 管理者側は PC での一覧性を、保護者側はスマートフォンでの操作性を重視する。色だけで状態を表さず、文字やアイコンを併用する。
- 配色は requirements.md 7.2 のパレットを `src/app/globals.css` の `@theme` に一元定義し、画面ではテーマ名のクラス（例：`bg-primary`）だけを使う。色コードを直接書かない。
- ダークモードは採用しない（`dark:` クラスや `prefers-color-scheme` を使わない）。
- 表示言語は日本語。フォントは Noto Sans JP を `next/font/google` で読み込む。
