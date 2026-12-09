// PreToolUse フック：秘密情報を含む環境変数ファイルへの編集をブロックする。
// - Edit / Write / NotebookEdit：対象パスのファイル名で判定する
// - Bash / PowerShell：.env 系ファイル名と書き込み系の操作を両方含むコマンドを拒否する（簡易判定）
// 秘密情報を出力しないよう、メッセージにはファイル名だけを含め、ファイル内容やコマンド全文は出さない。

import {
  baseName,
  findProtectedEnvTokens,
  isProtectedEnvFileName,
  readHookInput,
} from "./lib/env-files.mjs";

const FILE_TOOLS = new Set(["Edit", "Write", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);

// リダイレクト・コピー・移動・削除・上書きなど、ファイルを変更しうる操作
const WRITE_OPERATION =
  />|\btee\b|\bsed\s+(-\w*\s+)*-i|\b(cp|mv|rm|truncate|dd|touch|del|copy|move|ren)\b|\b(Set|Add|Clear)-Content\b|\bOut-File\b|\b(Remove|Copy|Move|New|Rename)-Item\b|\bWriteAllText\b/i;

function deny(fileName) {
  const reason =
    `${fileName} は秘密情報を含む環境変数ファイルのため、Claude による編集はブロックされています` +
    "（.claude/hooks/protect-env-files.mjs）。値の設定はユーザーが手動で行ってください。" +
    "テンプレートを更新する場合は .env.example を編集してください。";
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
}

function findBlockedFile(toolName, toolInput) {
  if (FILE_TOOLS.has(toolName)) {
    const filePath = toolInput.file_path ?? toolInput.notebook_path ?? "";
    const fileName = baseName(filePath);
    return isProtectedEnvFileName(fileName) ? fileName : null;
  }
  if (SHELL_TOOLS.has(toolName)) {
    const command = toolInput.command ?? "";
    const tokens = findProtectedEnvTokens(command);
    return tokens.length > 0 && WRITE_OPERATION.test(command)
      ? tokens[0]
      : null;
  }
  return null;
}

try {
  const input = await readHookInput();
  const blocked = findBlockedFile(input.tool_name, input.tool_input ?? {});
  if (blocked) deny(blocked);
  process.exit(0);
} catch (error) {
  // 判定できない場合は安全側に倒す（settings.json の onFailure: "block" で操作を止める）。
  // 入力内容は出力しない。
  process.stderr.write(
    `protect-env-files: 入力を判定できませんでした（${error?.name ?? "Error"}）\n`,
  );
  process.exit(1);
}
