// 開発用のSupabaseで、管理者アカウント1つのパスワードだけを再設定する（UIDは変わらない）。
// 秘密情報を扱うため、ユーザーが自分のPowerShellで実行する（Claudeは実行しない）。
//
//   node --env-file=.env.local scripts/reset-admin-password.mjs
//
// - テスト用アカウントは対象にできない。
// - パスワード・APIキー・サーバーからのエラー文は、表示も保存もしない。

import { isDeepStrictEqual } from "node:util";
import {
  ACCOUNTS,
  connectToSupabase,
  describe,
  readLinkedProject,
  SafeError,
  verifyTarget,
} from "./create-test-accounts.mjs";
import { askHidden, askVisible } from "./prompt.mjs";

const CONFIRMATION = "再設定";
const TEST_EMAILS = new Set(ACCOUNTS.map(({ email }) => email));
const UPDATED_NOTE =
  "パスワードは更新されました。もう一度実行しても問題ありません。";

async function listUsers(admin) {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) {
    throw new SafeError(`Supabaseに接続できません（${describe(error)}）。`);
  }
  return data.users;
}

function findTarget(users, input) {
  const email = input.trim().toLowerCase();
  if (TEST_EMAILS.has(email)) {
    throw new SafeError(
      "テスト用アカウントは再設定できません。何も変更していません。",
    );
  }
  const matches = users.filter((user) => user.email === email);
  if (matches.length !== 1) {
    throw new SafeError(
      "このメールアドレスは登録されていません。何も変更していません。",
    );
  }
  return matches[0];
}

async function askNewPassword(ask) {
  const password = await ask.hidden("新しいパスワード（表示されません）: ");
  // サーバーが扱えるのは72文字まで。空白や全角文字は、入力の間違いを防ぐため断る。
  if (!/^[\x21-\x7e]{12,72}$/.test(password)) {
    throw new SafeError(
      "パスワードは、半角の英数字と記号で12〜72文字にしてください（空白は使えません）。何も変更していません。",
    );
  }
  if (password !== (await ask.hidden("もう一度（表示されません）: "))) {
    throw new SafeError(
      "2回の入力が一致しませんでした。何も変更していません。",
    );
  }
  return password;
}

async function updatePassword(admin, target, password) {
  const { error } = await admin.auth.admin.updateUserById(target.id, {
    password,
  });
  if (!error) return;
  // 4xxは、サーバーが断ったことが確実。それ以外は、更新後に通信が切れた可能性がある。
  const isRejected = error.status >= 400 && error.status < 500;
  throw new SafeError(
    isRejected
      ? `更新できませんでした（${describe(error)}）。何も変更していません。`
      : "更新されたか確認できません。新しいパスワードでログインできるかを確認してください。",
  );
}

async function verifyResult({ admin, publicClient, before, target, password }) {
  const signIn = await publicClient.auth.signInWithPassword({
    email: target.email,
    password,
  });
  if (signIn.error) {
    throw new SafeError(
      `${UPDATED_NOTE}ただし、ログインの確認に失敗しました（${describe(signIn.error)}）。`,
    );
  }
  const signOut = await publicClient.auth.signOut({ scope: "local" });

  const after = await listUsers(admin).catch(() => null);
  if (!after) {
    throw new SafeError(
      `${UPDATED_NOTE}ログインもできましたが、ほかのアカウントを確認できませんでした。`,
    );
  }
  const keepsId =
    signIn.data.user.id === target.id &&
    after.some(({ id, email }) => id === target.id && email === target.email);
  if (!keepsId) throw new SafeError("UIDが一致しません。相談してください。");

  const others = (users) =>
    users
      .filter(({ id }) => id !== target.id)
      .sort((a, b) => a.id.localeCompare(b.id));
  if (!isDeepStrictEqual(others(before), others(after))) {
    throw new SafeError(
      `${UPDATED_NOTE}ただし、同じ時間にほかのアカウントの情報が変わりました。相談してください。`,
    );
  }
  if (signOut.error) {
    throw new SafeError(
      `${UPDATED_NOTE}ただし、確認用のログインを終了できませんでした。`,
    );
  }
}

// テストで差し替えられるよう、外部とのやり取りは引数で受け取る。
export async function run({
  env,
  linkedProject,
  ask,
  connect = connectToSupabase,
  log = console.log,
}) {
  verifyTarget(env, linkedProject);
  // この設定があると、通信の内容（パスワードやキー）が画面に表示されうる。
  if (env.NODE_DEBUG || env.NODE_OPTIONS) {
    throw new SafeError(
      "環境変数 NODE_DEBUG・NODE_OPTIONS が設定されているため中止しました。",
    );
  }
  log(`接続先: ${linkedProject.name}`);

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const admin = connect(url, env.SUPABASE_SECRET_KEY);
  const publicClient = connect(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  const email = await ask.visible("ご自身の管理者メールアドレス: ");
  const before = await listUsers(admin);
  const target = findTarget(before, email);
  log(
    `対象のアカウントが見つかりました（UIDの先頭: ${target.id.slice(0, 8)}）`,
  );

  const password = await askNewPassword(ask);
  const answer = await ask.visible(
    `このアカウントのパスワードだけを変更します。よければ「${CONFIRMATION}」と入力: `,
  );
  if (answer.trim() !== CONFIRMATION) {
    throw new SafeError("取り消しました。何も変更していません。");
  }

  await updatePassword(admin, target, password);
  await verifyResult({ admin, publicClient, before, target, password });
  log("新しいパスワードでログインできることを確認しました。");
  log("UIDと、ほかのアカウントに変化はありません。");
  log("完了しました。");
}

if (import.meta.main) {
  try {
    await run({
      env: process.env,
      linkedProject: readLinkedProject(),
      ask: { visible: askVisible, hidden: askHidden },
    });
  } catch (error) {
    // 想定外のエラーの内容には、秘密情報が含まれうるため表示しない。
    const reason =
      error instanceof SafeError ? error.message : "想定外のエラーです。";
    console.error(`中止: ${reason}`);
    process.exitCode = 1;
  }
}
