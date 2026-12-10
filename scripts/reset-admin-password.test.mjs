// 実行: node --test scripts/
// クラウドには接続しない。PC内の偽サーバーと、ダミーの値だけを使う。

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { SafeError } from "./create-test-accounts.mjs";
import { askHidden, askVisible } from "./prompt.mjs";
import { run } from "./reset-admin-password.mjs";

const REF = "abcdefghijklmnopqrst";
const SECRET_KEY = "sb_secret_dummy";
const PUBLIC_KEY = "sb_publishable_dummy";
const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co`,
  SUPABASE_SECRET_KEY: SECRET_KEY,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLIC_KEY,
};
const LINKED = { name: "meeting-scheduler-dev", ref: REF };

const OWNER = "00000000-0000-4000-8000-000000000001";
const EMAIL = "owner@example.com";
const OLD_PASSWORD = "old-Password-1";
const NEW_PASSWORD = "new-Passw0rd!\"#$%&'()\\`~";
const LIST = "GET /auth/v1/admin/users";
const UPDATE = `PUT /auth/v1/admin/users/${OWNER}`;
const SIGN_IN = "POST /auth/v1/token";
const SIGN_OUT = "POST /auth/v1/logout";

let server, baseUrl, users, requests, respond, shown;

const publicView = ({ id, email, updated_at }) => ({ id, email, updated_at });
const operations = () => requests.map(({ operation }) => operation);
const updates = () =>
  requests.filter(({ operation }) => /^PUT/.test(operation));

async function handle(request, response) {
  let text = "";
  for await (const chunk of request) text += chunk;
  const url = new URL(request.url, baseUrl);
  const operation = `${request.method} ${url.pathname}`;
  const body = text ? JSON.parse(text) : {};
  requests.push({
    operation,
    key: request.headers.apikey,
    body,
    search: url.search,
  });
  const reply = (status, data) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(data));
  };
  // 実際のサーバーが値を返してきても表示しないことを、確かめられるようにする。
  const fail = (status, error_code) => reply(status, { error_code, msg: text });

  if (respond?.(operation, { reply, fail, response, body }) === true) return;
  if (operation === LIST) return reply(200, { users: users.map(publicView) });
  if (request.method === "PUT") {
    const user = users.find(({ id }) => url.pathname.endsWith(`/${id}`));
    user.password = body.password;
    user.updated_at = "2099-01-02";
    return reply(200, publicView(user));
  }
  if (operation === SIGN_IN) {
    const user = users.find(
      (u) => u.email === body.email && u.password === body.password,
    );
    return user
      ? reply(200, {
          access_token: "dummy-token",
          refresh_token: "dummy-token",
          token_type: "bearer",
          expires_in: 3600,
          user: publicView(user),
        })
      : fail(400, "invalid_credentials");
  }
  if (operation === SIGN_OUT) return response.writeHead(204).end();
  fail(500, "unexpected_failure");
}

beforeEach(async () => {
  users = [
    [OWNER, EMAIL],
    ["00000000-0000-4000-8000-00000000000a", "test-admin-a@example.com"],
    ["00000000-0000-4000-8000-00000000000b", "test-admin-b@example.com"],
  ].map(([id, email]) => ({
    id,
    email,
    password: OLD_PASSWORD,
    updated_at: "2099-01-01",
  }));
  requests = [];
  shown = [];
  respond = undefined;
  server = createServer(handle);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** 入力の代わりに、決めた答えを順に返す。 */
function execute({
  email = EMAIL,
  passwords = [NEW_PASSWORD, NEW_PASSWORD],
  confirmation = "再設定",
  ...options
} = {}) {
  const visible = [email, confirmation];
  const hidden = [...passwords];
  const answer = (queue) => async (question) => {
    shown.push(question);
    return queue.shift();
  };
  return run({
    env: ENV,
    linkedProject: LINKED,
    ask: { visible: answer(visible), hidden: answer(hidden) },
    // 本来のURLの代わりに、必ずPC内の偽サーバーへつなぐ。
    connect: (_url, key) =>
      createClient(baseUrl, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    log: (message) => shown.push(message),
    ...options,
  });
}

async function expectAbort(options, pattern) {
  await assert.rejects(execute(options), (error) => {
    assert.ok(error instanceof SafeError, `固定の文言ではない: ${error}`);
    assert.match(error.message, pattern);
    shown.push(error.message);
    return true;
  });
  assertNothingSecretShown();
}

function assertNothingSecretShown() {
  const text = shown.join("\n");
  for (const secret of [
    NEW_PASSWORD,
    OLD_PASSWORD,
    SECRET_KEY,
    PUBLIC_KEY,
    "dummy-token",
  ]) {
    assert.ok(!text.includes(secret), "秘密情報が表示されています");
  }
}

test("UIDを変えず、対象のパスワードだけを1回更新する", async (t) => {
  const consoles = ["log", "error", "warn", "info", "debug"].map((name) =>
    t.mock.method(console, name, () => {}),
  );
  const before = structuredClone(users);
  await execute();

  assert.deepEqual(operations(), [LIST, UPDATE, SIGN_IN, SIGN_OUT, LIST]);
  const [update] = updates();
  assert.deepEqual(update.body, { password: NEW_PASSWORD });
  assert.deepEqual(
    requests.map(({ key }) => key),
    [SECRET_KEY, SECRET_KEY, PUBLIC_KEY, PUBLIC_KEY, SECRET_KEY],
  );
  // 操作した端末の確認用ログインだけを終了する。
  assert.match(requests[3].search, /scope=local/);
  assert.equal(users[0].id, OWNER);
  assert.equal(users[0].password, NEW_PASSWORD);
  assert.deepEqual(users.slice(1), before.slice(1));

  assert.match(shown.at(-1), /完了/);
  assertNothingSecretShown();
  assert.equal(consoles.flatMap(({ mock }) => mock.calls).length, 0);
});

test("メールアドレスの大文字や前後の空白は、違いとみなさない", async () => {
  await execute({ email: ` ${EMAIL.toUpperCase()} ` });
  assert.equal(updates().length, 1);
});

test("接続先が違えば、通信せずに中止する", async () => {
  for (const options of [
    { linkedProject: null },
    { linkedProject: { ...LINKED, name: "meeting-scheduler" } },
    { env: { ...ENV, NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co" } },
    { env: { ...ENV, SUPABASE_SECRET_KEY: "" } },
    { env: { ...ENV, NODE_DEBUG: "http" } },
    { env: { ...ENV, NODE_OPTIONS: "--inspect" } },
  ]) {
    await expectAbort(options, /確認できません|APIキー|NODE_DEBUG/);
  }
  assert.equal(requests.length, 0);
});

test("テスト用アカウントは対象にできない", async () => {
  for (const email of [
    "test-admin-a@example.com",
    "test-admin-b@example.com",
    " TEST-ADMIN-A@EXAMPLE.COM ",
  ]) {
    await expectAbort({ email }, /テスト用アカウント/);
  }
  assert.equal(updates().length, 0);
});

test("登録されていないメールアドレスでは、何も変更しない", async () => {
  for (const email of ["", " ", "other@example.com", "owner", "@", "%"]) {
    await expectAbort({ email }, /登録されていません/);
  }
  assert.equal(updates().length, 0);
});

test("パスワードの条件を満たさなければ、何も変更しない", async () => {
  for (const password of [
    "",
    "a".repeat(11),
    "a".repeat(73),
    `${NEW_PASSWORD} `,
    ` ${NEW_PASSWORD}`,
    "abcdef ghijkl",
    "ａｂｃｄｅｆｇｈｉｊｋｌ",
    "あいうえおかきくけこさし",
    "abcdefghijkl\t",
  ]) {
    await expectAbort({ passwords: [password, password] }, /12〜72文字/);
  }
  await expectAbort(
    { passwords: [NEW_PASSWORD, `${NEW_PASSWORD}x`] },
    /一致しません/,
  );
  assert.equal(updates().length, 0);
});

test("文字数の境界（12・72文字）は受け付ける", async () => {
  for (const length of [12, 72]) {
    const password = "a".repeat(length);
    await execute({ passwords: [password, password] });
    assert.equal(users[0].password, password);
  }
});

test("最後の確認で「再設定」以外なら、何も変更しない", async () => {
  for (const confirmation of ["", "y", "yes", "はい", "再設定しない"]) {
    await expectAbort({ confirmation }, /取り消し/);
  }
  assert.equal(updates().length, 0);
});

test("アカウントを確認できなければ、何も変更しない", async () => {
  respond = (operation, { fail }) =>
    operation === LIST && (fail(403, "not_admin"), true);
  await expectAbort({}, /接続できません（not_admin）/);
  assert.equal(updates().length, 0);
});

test("サーバーが断った場合は、変更していないと伝える", async () => {
  respond = (operation, { fail }) =>
    operation === UPDATE && (fail(422, "weak_password"), true);
  await expectAbort({}, /weak_password.*何も変更していません/);
  assert.equal(users[0].password, OLD_PASSWORD);
});

test("更新の途中で通信が切れた場合は、不明だと伝える", async () => {
  respond = (operation, { response }) =>
    operation === UPDATE && (response.destroy(), true);
  await expectAbort({}, /更新されたか確認できません/);
});

test("更新後の確認に失敗した場合は、更新済みだと伝える", async () => {
  respond = (operation, { fail }) =>
    operation === SIGN_IN && (fail(429, "over_request_rate_limit"), true);
  await expectAbort({}, /更新されました.*over_request_rate_limit/);

  respond = (operation, { fail }) =>
    operation === SIGN_OUT && (fail(500, "unexpected_failure"), true);
  await expectAbort({}, /更新されました.*ログインを終了できません/);

  let lists = 0;
  respond = (operation, { fail }) =>
    operation === LIST && ++lists === 2 && (fail(500, "x"), true);
  await expectAbort({}, /更新されました.*ほかのアカウントを確認できません/);
});

test("ほかのアカウントやUIDの変化を検出する", async () => {
  respond = (operation) => {
    if (operation === UPDATE) users[1].updated_at = "2099-01-03";
  };
  await expectAbort({}, /ほかのアカウントの情報が変わりました/);

  respond = (operation) => {
    if (operation === SIGN_OUT) users[0].id = users[0].id.replace(/1$/, "2");
  };
  await expectAbort({}, /UIDが一致しません/);
});

test("画面のない状態では、入力を受け付けずに終了する", () => {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "reset-admin-password.mjs")],
    { env: { SystemRoot: process.env.SystemRoot }, encoding: "utf8" },
  );
  // 環境変数がないため、接続先の確認で止まる。
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^中止: .*\n$/);
});

////////////////////////////////////////////////////////////////////////////////
// 入力欄
////////////////////////////////////////////////////////////////////////////////

function createTerminal({ isTTY = true } = {}) {
  const input = Object.assign(new PassThrough(), {
    isTTY,
    isRaw: false,
    setRawMode(value) {
      input.isRaw = value;
    },
  });
  const output = Object.assign(new PassThrough(), { isTTY });
  let text = "";
  output.on("data", (chunk) => (text += chunk));
  return { input, output, screen: () => text };
}

test("伏せた入力は、画面に1文字も出さない", async () => {
  const cases = [
    [["secret-value\r"], "secret-value"],
    [["s", "e", "c", "r", "e", "t", "\r"], "secret"],
    [["secrey\b", "t\r"], "secret"],
    [["secrey\u007ft\r"], "secret"],
    [["\u001b[D", "secret", "\u001b[A", "\r"], "secret"],
    [["\b\b", "secret\r\n"], "secret"],
    [["\r"], ""],
  ];
  for (const [chunks, expected] of cases) {
    const terminal = createTerminal();
    const promise = askHidden("質問: ", terminal);
    assert.equal(terminal.input.isRaw, true);
    for (const chunk of chunks) {
      terminal.input.write(chunk);
      await new Promise(setImmediate);
    }
    assert.equal(await promise, expected);
    assert.equal(terminal.input.isRaw, false);
    assert.equal(terminal.screen(), "質問: \n");
  }
});

test("Ctrl+C と Ctrl+D で取り消し、ターミナルを元に戻す", async () => {
  for (const key of ["\u0003", "\u0004"]) {
    const terminal = createTerminal();
    const promise = askHidden("質問: ", terminal);
    terminal.input.write(`secret${key}`);
    await assert.rejects(promise, SafeError);
    assert.equal(terminal.input.isRaw, false);
    assert.equal(terminal.screen(), "質問: \n");
  }
  const terminal = createTerminal();
  const promise = askVisible("質問: ", terminal);
  terminal.input.write("\u0003");
  await assert.rejects(promise, SafeError);
});

test("表示する入力の後に、続けて伏せた入力ができる", async () => {
  const terminal = createTerminal();
  const first = askVisible("1: ", terminal);
  terminal.input.write("visible\r");
  assert.equal(await first, "visible");
  const second = askHidden("2: ", terminal);
  terminal.input.write("secret\r");
  assert.equal(await second, "secret");
  const third = askVisible("3: ", terminal);
  terminal.input.write("再設定\r");
  assert.equal(await third, "再設定");
  assert.ok(!terminal.screen().includes("secret"));
});

test("画面のない状態では、入力を受け付けない", async () => {
  const terminal = createTerminal({ isTTY: false });
  await assert.rejects(askHidden("質問: ", terminal), SafeError);
  await assert.rejects(askVisible("質問: ", terminal), SafeError);
  assert.equal(terminal.screen(), "");
});
