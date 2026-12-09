// PostToolUse フック：Edit / Write で編集したファイルだけを Prettier で整形する。
// 次のファイルは対象外：プロジェクト外のファイル、環境変数ファイル、
// .gitignore・.prettierignore で除外されたファイル、Prettier が対応していない形式。
// 整形の失敗では作業を止めない（Lint・型チェックで検出する）。エラー時もファイル内容は出力しない。

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";
import {
  baseName,
  isProtectedEnvFileName,
  readHookInput,
} from "./lib/env-files.mjs";

// このスクリプトは <project>/.claude/hooks/ にあるため、2つ上をプロジェクトルートとする
// （環境変数のパス形式がシェルによって異なる問題を避ける）。
const projectDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

function isInsideProject(filePath) {
  const relative = path.relative(projectDir, filePath);
  return (
    relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)
  );
}

async function formatFile(filePath) {
  if (!isInsideProject(filePath) || isProtectedEnvFileName(baseName(filePath)))
    return;

  const info = await prettier.getFileInfo(filePath, {
    ignorePath: [
      path.join(projectDir, ".gitignore"),
      path.join(projectDir, ".prettierignore"),
    ],
    resolveConfig: true,
  });
  if (info.ignored || !info.inferredParser) return;

  const options = (await prettier.resolveConfig(filePath)) ?? {};
  const source = await readFile(filePath, "utf8");
  const formatted = await prettier.format(source, {
    ...options,
    filepath: filePath,
  });
  if (formatted !== source) await writeFile(filePath, formatted, "utf8");
}

let relativePath = "";
try {
  const input = await readHookInput();
  const filePath = input.tool_input?.file_path;
  if (typeof filePath === "string" && filePath !== "") {
    const absolutePath = path.resolve(projectDir, filePath);
    relativePath = path.relative(projectDir, absolutePath);
    await formatFile(absolutePath);
  }
} catch (error) {
  // エラーの詳細（コード片を含みうる）は出さず、ファイル名と種類だけを伝える。
  process.stderr.write(
    `format-edited-file: ${relativePath || "（不明なファイル）"} を整形できませんでした（${error?.name ?? "Error"}）\n`,
  );
}
process.exit(0);
