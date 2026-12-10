// テスト専用の管理者アカウント2つを開発用のSupabaseに作り、認証情報を .env.test.local に保存する。
// 手順は docs/test-accounts.md。秘密情報を読み書きするため、ユーザーが自分で実行する。
//
// - アカウントの変更・削除、ファイルの上書きは行わない。
// - パスワード・APIキー・サーバーからのエラー文は表示しない。

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";

const PROJECT_NAME = "meeting-scheduler-dev";
const ENV_FILE_NAME = ".env.test.local";
const ROOT = join(import.meta.dirname, "..");
const RESUME_GUIDE =
  "認証情報は保存済みです。--resume を付けて実行すると、続きから再開できます。";

export const ACCOUNTS = [
  {
    label: "管理者A",
    prefix: "TEST_ADMIN_A",
    email: "test-admin-a@example.com",
  },
  {
    label: "管理者B",
    prefix: "TEST_ADMIN_B",
    email: "test-admin-b@example.com",
  },
];

// 画面に表示してよい、固定の文言だけを持つエラー
export class SafeError extends Error {}

// 値を含まないことが確実な、Supabaseのエラーコードだけを表示する。
export function describe(error) {
  const code = String(error?.code ?? "");
  return /^[a-z_]{1,40}$/.test(code) ? code : "通信エラーなど";
}

export function generatePassword() {
  // 192ビットの乱数。英数字と「-」「_」だけの32文字になる。
  return randomBytes(24).toString("base64url");
}

// 接続先が開発用プロジェクトであることを、通信する前に確かめる。
export function verifyTarget(env, linkedProject) {
  const { name, ref } = linkedProject ?? {};
  const isExpectedUrl =
    /^[a-z]{20}$/.test(ref ?? "") &&
    env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ===
      `https://${ref}.supabase.co`;
  if (name !== PROJECT_NAME || !isExpectedUrl) {
    throw new SafeError(`接続先が ${PROJECT_NAME} だと確認できません。`);
  }
  if (
    !env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_") ||
    !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")
  ) {
    throw new SafeError(".env.local のAPIキーが未設定か、種類が違います。");
  }
}

export function isGitIgnored(root, fileName) {
  try {
    // 対象外なら成功し、そうでなければ（Gitで管理済みの場合も）失敗する。
    execFileSync("git", ["check-ignore", "-q", fileName], {
      cwd: root,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function generateCredentials(envFile) {
  const accounts = ACCOUNTS.map((account) => ({
    ...account,
    password: generatePassword(),
  }));
  const lines = accounts.flatMap(({ prefix, email, password }) => [
    `${prefix}_EMAIL=${email}`,
    `${prefix}_PASSWORD=${password}`,
  ]);
  try {
    // wx：すでにファイルがあれば失敗する（上書きしない）。
    writeFileSync(envFile, `${lines.join("\n")}\n`, {
      flag: "wx",
      mode: 0o600,
    });
  } catch {
    throw new SafeError(`${ENV_FILE_NAME} を保存できませんでした。`);
  }
  return accounts;
}

function loadCredentials(envFile) {
  let saved;
  try {
    saved = parseEnv(readFileSync(envFile, "utf8"));
  } catch {
    throw new SafeError(`${ENV_FILE_NAME} を読み込めませんでした。`);
  }
  return ACCOUNTS.map((account) => {
    const password = saved[`${account.prefix}_PASSWORD`] ?? "";
    if (
      saved[`${account.prefix}_EMAIL`] !== account.email ||
      !/^[\w-]{32}$/.test(password)
    ) {
      throw new SafeError(
        `${ENV_FILE_NAME} は、このスクリプトが作った内容ではありません。`,
      );
    }
    return { ...account, password };
  });
}

// 新しく作る場合は、同じメールアドレスがないことを先に確かめる。
async function assertNoTestAccounts(admin) {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) {
    throw new SafeError(`Supabaseに接続できません（${describe(error)}）。`);
  }
  const emails = new Set(ACCOUNTS.map(({ email }) => email));
  if (data.users.some(({ email }) => emails.has(email))) {
    throw new SafeError("テスト用アカウントがすでにあります。");
  }
}

// 前回作れていた場合は、保存済みのパスワードで本当にログインできるかを確かめる。
async function assertCanSignIn(publicClient, { label, email, password }) {
  const { error } = await publicClient.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    throw new SafeError(
      `${label}: すでにありますが、ログインを確認できません（${describe(error)}）。`,
    );
  }
}

async function ensureAccount(account, { admin, publicClient, resume, log }) {
  const { error } = await admin.auth.admin.createUser({
    email: account.email,
    password: account.password,
    email_confirm: true,
  });
  if (!error) {
    log(`${account.label}: 作成しました。`);
    return;
  }
  if (!resume || error.code !== "email_exists") {
    throw new SafeError(
      `${account.label}: 作成できませんでした（${describe(error)}）。${RESUME_GUIDE}`,
    );
  }
  await assertCanSignIn(publicClient, account);
  log(`${account.label}: 作成済みです。`);
}

export function connectToSupabase(url, key) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// テストで差し替えられるよう、外部とのやり取りは引数で受け取る。
export async function run({
  env,
  linkedProject,
  envFile,
  isIgnored,
  resume = false,
  connect = connectToSupabase,
  log = console.log,
}) {
  verifyTarget(env, linkedProject);
  log(`接続先: ${PROJECT_NAME}`);

  if (!isIgnored) {
    throw new SafeError(`${ENV_FILE_NAME} がGitの管理対象外になっていません。`);
  }
  if (!resume && existsSync(envFile)) {
    throw new SafeError(
      `${ENV_FILE_NAME} がすでにあるため、上書きせずに中止しました。`,
    );
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const admin = connect(url, env.SUPABASE_SECRET_KEY);
  const publicClient = connect(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  if (!resume) await assertNoTestAccounts(admin);
  // 途中で失敗してもパスワードを失わないよう、アカウントを作る前に保存する。
  const accounts = resume
    ? loadCredentials(envFile)
    : generateCredentials(envFile);

  for (const account of accounts) {
    await ensureAccount(account, { admin, publicClient, resume, log });
  }
  log("完了しました。");
}

export function readLinkedProject() {
  try {
    const file = join(ROOT, "supabase", ".temp", "linked-project.json");
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

if (import.meta.main) {
  try {
    await run({
      env: process.env,
      linkedProject: readLinkedProject(),
      envFile: join(ROOT, ENV_FILE_NAME),
      isIgnored: isGitIgnored(ROOT, ENV_FILE_NAME),
      resume: process.argv.includes("--resume"),
    });
  } catch (error) {
    // 想定外のエラーの内容には、秘密情報が含まれうるため表示しない。
    const reason =
      error instanceof SafeError ? error.message : "想定外のエラーです。";
    console.error(`中止: ${reason}`);
    process.exitCode = 1;
  }
}
