// 実行: node --test scripts/
// クラウドには接続しない。PC内の偽サーバーと、ダミーの値だけを使う。

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import {
  generatePassword,
  isGitIgnored,
  run,
  SafeError,
  verifyTarget,
} from "./create-test-accounts.mjs";

const REF = "abcdefghijklmnopqrst";
const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co`,
  SUPABASE_SECRET_KEY: "sb_secret_dummy",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_dummy",
};
const LINKED = { name: "meeting-scheduler-dev", ref: REF };
const EXISTING = { email: "existing@example.com", password: "dummy-existing" };
const EMAIL_A = "test-admin-a@example.com";
const EMAIL_B = "test-admin-b@example.com";

let dir, envFile, server, baseUrl, users, requests, respond, logs;

// 認証サーバーの代わり。許可した3種類以外の操作（変更・削除など）は500を返す。
async function handle(request, response) {
  let text = "";
  for await (const chunk of request) text += chunk;
  const path = new URL(request.url, baseUrl).pathname;
  const operation = `${request.method} ${path}`;
  const body = text ? JSON.parse(text) : {};
  requests.push({ operation, key: request.headers.apikey, body });

  const reply = (status, data) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(data));
  };
  const fail = (status, error_code) => reply(status, { error_code, msg: text });

  if (respond?.(operation, body, { fail, response }) === true) return;
  if (operation === "GET /auth/v1/admin/users") {
    return reply(200, {
      users: users.map(({ email }) => ({ id: email, email })),
    });
  }
  if (operation === "POST /auth/v1/admin/users") {
    if (users.some(({ email }) => email === body.email)) {
      return fail(422, "email_exists");
    }
    users.push({ email: body.email, password: body.password });
    return reply(200, { id: body.email, email: body.email });
  }
  if (operation === "POST /auth/v1/token") {
    return users.some(
      (u) => u.email === body.email && u.password === body.password,
    )
      ? reply(200, {
          access_token: "dummy",
          refresh_token: "dummy",
          token_type: "bearer",
          expires_in: 3600,
          user: { id: body.email },
        })
      : fail(400, "invalid_credentials");
  }
  fail(500, "unexpected_failure");
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "test-accounts-"));
  envFile = join(dir, "output.env");
  users = [{ ...EXISTING }];
  requests = [];
  logs = [];
  respond = undefined;
  server = createServer(handle);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  rmSync(dir, { recursive: true });
});

const execute = (options = {}) =>
  run({
    env: ENV,
    linkedProject: LINKED,
    envFile,
    isIgnored: true,
    // 本来のURLの代わりに、必ずPC内の偽サーバーへつなぐ。
    connect: (_url, key) =>
      createClient(baseUrl, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    log: (message) => logs.push(message),
    ...options,
  });

// 失敗を確かめ、表示される文言をログに加える。
async function expectAbort(options, pattern) {
  await assert.rejects(execute(options), (error) => {
    assert.ok(error instanceof SafeError, "固定の文言のエラーであること");
    assert.match(error.message, pattern);
    logs.push(error.message);
    return true;
  });
}

const savedEnv = () => parseEnv(readFileSync(envFile, "utf8"));

function assertNoSecretsShown() {
  const secrets = [
    ENV.SUPABASE_SECRET_KEY,
    ENV.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    EXISTING.email,
    ...requests.map(({ body }) => body.password).filter(Boolean),
  ];
  const shown = logs.join("\n");
  for (const secret of secrets) assert.ok(!shown.includes(secret));
}

test("2つのアカウントを作り、同じパスワードを保存する", async () => {
  await execute();

  const saved = savedEnv();
  assert.deepEqual(users, [
    EXISTING,
    { email: EMAIL_A, password: saved.TEST_ADMIN_A_PASSWORD },
    { email: EMAIL_B, password: saved.TEST_ADMIN_B_PASSWORD },
  ]);
  assert.equal(saved.TEST_ADMIN_A_EMAIL, EMAIL_A);
  assert.equal(saved.TEST_ADMIN_B_EMAIL, EMAIL_B);
  assert.deepEqual(
    requests.map(({ operation, key }) => [operation, key]),
    [
      ["GET /auth/v1/admin/users", ENV.SUPABASE_SECRET_KEY],
      ["POST /auth/v1/admin/users", ENV.SUPABASE_SECRET_KEY],
      ["POST /auth/v1/admin/users", ENV.SUPABASE_SECRET_KEY],
    ],
  );
  assert.ok(requests.slice(1).every(({ body }) => body.email_confirm === true));
  assertNoSecretsShown();
});

test("パスワードは32文字で、毎回異なる", () => {
  const passwords = Array.from({ length: 1000 }, generatePassword);
  assert.equal(new Set(passwords).size, 1000);
  for (const password of passwords)
    assert.match(password, /^[A-Za-z0-9_-]{32}$/);
});

test("接続先やAPIキーが違えば、通信せずに中止する", async () => {
  const otherRef = "zzzzzzzzzzzzzzzzzzzz";
  const wrongTargets = [
    [ENV, null],
    [ENV, { ...LINKED, name: "meeting-scheduler" }],
    [ENV, { ...LINKED, ref: otherRef }],
    [ENV, { name: LINKED.name }],
    [{ ...ENV, NEXT_PUBLIC_SUPABASE_URL: undefined }, LINKED],
    [{ ...ENV, NEXT_PUBLIC_SUPABASE_URL: `http://${REF}.supabase.co` }, LINKED],
    [
      {
        ...ENV,
        NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co.evil.example`,
      },
      LINKED,
    ],
  ];
  for (const [env, linkedProject] of wrongTargets) {
    await expectAbort(
      { env, linkedProject },
      /接続先が meeting-scheduler-dev だと確認できません/,
    );
  }
  for (const env of [
    { ...ENV, SUPABASE_SECRET_KEY: undefined },
    { ...ENV, SUPABASE_SECRET_KEY: ENV.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
    { ...ENV, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: ENV.SUPABASE_SECRET_KEY },
  ]) {
    await expectAbort({ env }, /APIキーが未設定か、種類が違います/);
  }
  verifyTarget(
    { ...ENV, NEXT_PUBLIC_SUPABASE_URL: `${ENV.NEXT_PUBLIC_SUPABASE_URL}/` },
    LINKED,
  );

  assert.equal(requests.length, 0);
  assert.ok(!existsSync(envFile));
  assertNoSecretsShown();
});

test("保存先のファイルがあれば、上書きせずに中止する", async () => {
  writeFileSync(envFile, "ORIGINAL=1\n");
  await expectAbort({}, /上書きせずに中止/);
  assert.equal(readFileSync(envFile, "utf8"), "ORIGINAL=1\n");
  assert.equal(requests.length, 0);
});

test("確認の直後に保存先のファイルができた場合も、上書きしない", async () => {
  respond = (operation) => {
    if (operation.startsWith("GET")) writeFileSync(envFile, "ORIGINAL=1\n");
  };
  await expectAbort({}, /保存できませんでした/);
  assert.equal(readFileSync(envFile, "utf8"), "ORIGINAL=1\n");
  assert.deepEqual(users, [EXISTING]);
});

test("Gitの管理対象なら、通信せずに中止する", async () => {
  await expectAbort({ isIgnored: false }, /Gitの管理対象外になっていません/);
  assert.equal(requests.length, 0);
  assert.ok(!existsSync(envFile));
});

test("テスト用アカウントがすでにあれば、何も変えずに中止する", async () => {
  users.push({ email: EMAIL_B, password: "dummy-original" });
  const before = structuredClone(users);
  await expectAbort({}, /テスト用アカウントがすでにあります/);
  assert.deepEqual(users, before);
  assert.ok(!existsSync(envFile));
});

test("接続できなければ、ファイルを作らずに中止する", async () => {
  respond = (_operation, _body, { response }) => {
    response.destroy();
    return true;
  };
  await expectAbort({}, /Supabaseに接続できません/);
  assert.ok(!existsSync(envFile));
  assertNoSecretsShown();
});

test("片方で失敗しても値を表示せず、--resume で続きから再開できる", async () => {
  respond = (_operation, body, { fail }) => {
    if (body.email !== EMAIL_B) return false;
    // サーバーが、エラー文に入力値（パスワード）を含めて返した場合
    fail(422, "weak_password");
    return true;
  };
  await expectAbort(
    {},
    /管理者B: 作成できませんでした（weak_password）。.*--resume/,
  );
  const firstFile = readFileSync(envFile, "utf8");

  respond = undefined;
  await execute({ resume: true });

  assert.equal(readFileSync(envFile, "utf8"), firstFile);
  assert.deepEqual(users, [
    EXISTING,
    { email: EMAIL_A, password: savedEnv().TEST_ADMIN_A_PASSWORD },
    { email: EMAIL_B, password: savedEnv().TEST_ADMIN_B_PASSWORD },
  ]);
  assertNoSecretsShown();
});

test("作成後に通信が切れた場合も、--resume で確認できる", async () => {
  respond = (operation, body, { response }) => {
    if (operation !== "POST /auth/v1/admin/users") return false;
    users.push({ email: body.email, password: body.password });
    response.destroy();
    return true;
  };
  await expectAbort({}, /管理者A: 作成できませんでした（通信エラーなど）/);

  respond = undefined;
  await execute({ resume: true });
  await execute({ resume: true }); // 何度実行しても変わらない
  assert.equal(users.length, 3);
  assertNoSecretsShown();
});

test("--resume で、パスワードの違うアカウントは変更せずに中止する", async () => {
  await execute();
  users[1].password = "dummy-changed";
  const before = structuredClone(users);
  await expectAbort(
    { resume: true },
    /管理者A: すでにありますが、ログインを確認できません/,
  );
  assert.deepEqual(users, before);
  assertNoSecretsShown();
});

test("--resume で、ファイルがない・内容が違う場合は通信せずに中止する", async () => {
  await expectAbort({ resume: true }, /読み込めませんでした/);
  for (const content of [
    "",
    `TEST_ADMIN_A_EMAIL=${EXISTING.email}\nTEST_ADMIN_A_PASSWORD=${generatePassword()}\n`,
    `TEST_ADMIN_A_EMAIL=${EMAIL_A}\nTEST_ADMIN_A_PASSWORD=short\n`,
  ]) {
    writeFileSync(envFile, content);
    await expectAbort(
      { resume: true },
      /このスクリプトが作った内容ではありません/,
    );
    assert.equal(readFileSync(envFile, "utf8"), content);
  }
  assert.equal(requests.length, 0);
  assertNoSecretsShown();
});

test("Gitの管理対象外かどうかを判定できる", () => {
  const git = (...args) =>
    execFileSync("git", args, { cwd: dir, stdio: "ignore" });
  assert.equal(isGitIgnored(dir, "a.local"), false); // Gitのフォルダではない
  git("init");
  assert.equal(isGitIgnored(dir, "a.local"), false);
  writeFileSync(join(dir, ".gitignore"), "*.local\n");
  assert.equal(isGitIgnored(dir, "a.local"), true);
  // 対象外の設定があっても、すでに管理されている場合
  writeFileSync(join(dir, "a.local"), "");
  git("add", "-f", "a.local");
  assert.equal(isGitIgnored(dir, "a.local"), false);
});

test("環境変数なしで起動すると、値を表示せずに中止する", () => {
  const script = join(import.meta.dirname, "create-test-accounts.mjs");
  const env = { ...process.env };
  for (const name of Object.keys(ENV)) delete env[name];
  const result = spawnSync(process.execPath, [script], {
    env,
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "中止: 接続先が meeting-scheduler-dev だと確認できません。\n",
  );
});
