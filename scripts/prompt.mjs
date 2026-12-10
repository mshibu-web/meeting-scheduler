// ターミナルで文字を入力してもらう。

import { createInterface } from "node:readline/promises";
import { SafeError } from "./create-test-accounts.mjs";

const CANCELED = "取り消しました。何も変更していません。";

// 画面のない状態（パイプなど）では、入力が表示・記録されうるため受け付けない。
function assertTerminal({ input, output }) {
  if (!input.isTTY || !output.isTTY) {
    throw new SafeError("PowerShellの画面から、直接実行してください。");
  }
}

/** 入力した文字を表示する。 */
export async function askVisible(
  question,
  { input = process.stdin, output = process.stdout } = {},
) {
  assertTerminal({ input, output });
  const controller = new AbortController();
  // 履歴に残さない。
  const readline = createInterface({ input, output, historySize: 0 });
  readline.on("close", () => controller.abort());
  try {
    return await readline.question(question, { signal: controller.signal });
  } catch {
    throw new SafeError(CANCELED);
  } finally {
    readline.close();
  }
}

/** 入力した文字を、伏せ字や文字数も含めて表示しない。 */
export async function askHidden(
  question,
  { input = process.stdin, output = process.stdout } = {},
) {
  assertTerminal({ input, output });
  output.write(question);
  // 打った文字をターミナルが表示しないようにする。
  input.setRawMode(true);
  input.setEncoding("utf8");
  let onData;
  try {
    return await new Promise((resolve, reject) => {
      let value = "";
      onData = (chunk) => {
        // 矢印キーなどの制御用の文字列は無視する。
        if (chunk.startsWith("\u001b")) return;
        for (const char of chunk) {
          if (char === "\r" || char === "\n") return resolve(value);
          if (char === "\u0003" || char === "\u0004") {
            return reject(new SafeError(CANCELED));
          }
          if (char === "\b" || char === "\u007f") value = value.slice(0, -1);
          else value += char;
        }
      };
      input.on("data", onData);
      input.resume();
    });
  } finally {
    input.off("data", onData);
    input.setRawMode(false);
    input.pause();
    output.write("\n");
  }
}
