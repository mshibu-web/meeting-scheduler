import { MAX_CHILDREN } from "@/features/events/headcount";

/** 園児名の上限（DBの制約と同じ値） */
export const MAX_NAME_LENGTH = 50;

export type ParsedNames = {
  /** 登録する名前（入力の順） */
  names: string[];
  /** 取り除いた空行の数 */
  blankLineCount: number;
  /** 長すぎて登録できない名前 */
  tooLongNames: string[];
  /** 入力の中、または登録済みの名前と同じもの（同姓同名の可能性があるため、登録はできる） */
  duplicateNames: string[];
  /** 登録すると、園児の上限（100人）を超えるか */
  exceedsLimit: boolean;
};

/**
 * 1行に1人の名前を分解する。Excelなどから貼り付けた場合に備え、
 * 前後の空白を除き、タブで区切られた列（姓と名など）は空白でつなぐ。
 */
export function parseNames(
  text: string,
  existingNames: readonly string[],
): ParsedNames {
  const lines = text.split(/\r\n|\r|\n/).map(normalizeLine);
  // 最後の改行の後ろの空行は、数えない。
  while (lines.length > 0 && lines.at(-1) === "") lines.pop();

  const names = lines.filter((line) => line !== "");
  const seen = new Set(existingNames.map(normalizeLine));
  const duplicates = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }

  return {
    names,
    blankLineCount: lines.length - names.length,
    tooLongNames: names.filter((name) => !isValidNameLength(name)),
    duplicateNames: [...duplicates],
    exceedsLimit: existingNames.length + names.length > MAX_CHILDREN,
  };
}

/** 登録できる入力か（名前が1つ以上あり、長すぎる名前がなく、上限を超えない）。 */
export function canRegister(parsed: ParsedNames): boolean {
  return (
    parsed.names.length > 0 &&
    parsed.tooLongNames.length === 0 &&
    !parsed.exceedsLimit
  );
}

/**
 * 名前の長さが1〜50文字か。DBの char_length と同じく、
 * 「𠮷」のような字（JavaScriptでは長さ2）も1文字と数える。
 */
export function isValidNameLength(name: string): boolean {
  const length = [...name].length;
  return length >= 1 && length <= MAX_NAME_LENGTH;
}

/** 1人分の名前を整える。空白だけなら空文字を返す。 */
export function normalizeLine(line: string): string {
  return line
    .split("\t")
    .map((cell) => cell.trim())
    .filter((cell) => cell !== "")
    .join(" ");
}
