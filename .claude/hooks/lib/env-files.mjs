// 秘密情報を含む環境変数ファイル（.env / .env.local / .env.production など）を判定する。
// テンプレートの .env.example だけは編集を許可する。

const ALLOWED_ENV_FILES = new Set([".env.example"]);

// ".env" で始まるファイル名（.env, .env.local, .env.development.local, .envrc など）
const ENV_FILE_NAME = /^\.env[\w.-]*$/i;

/** ファイル名（パスの末尾）が保護対象の環境変数ファイルかどうか */
export function isProtectedEnvFileName(fileName) {
  const name = fileName.toLowerCase();
  return ENV_FILE_NAME.test(name) && !ALLOWED_ENV_FILES.has(name);
}

/** Windows・POSIX どちらの区切り文字でもファイル名を取り出す */
export function baseName(filePath) {
  return filePath.split(/[\\/]/).pop() ?? "";
}

// コマンド文字列中の ".env..." という語（ワイルドカード含む）
const ENV_TOKEN = /(?:^|[\s"'`=/\\:(])(\.env[\w.*-]*)/gi;

/** コマンド文字列に含まれる保護対象の環境変数ファイル名を返す */
export function findProtectedEnvTokens(command) {
  return [...command.matchAll(ENV_TOKEN)]
    .map((match) => match[1])
    .filter((token) => !ALLOWED_ENV_FILES.has(token.toLowerCase()));
}

/** フックの標準入力（JSON）を読み取る */
export async function readHookInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  return JSON.parse(raw);
}
