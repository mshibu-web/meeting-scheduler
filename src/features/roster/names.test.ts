import { describe, expect, test } from "vitest";
import { canRegister, normalizeLine, parseNames } from "./names";

describe("貼り付けた名前の分解", () => {
  test("改行の種類によらず1行1人にし、前後の空白（全角も）と空行を除く", () => {
    const parsed = parseNames(
      "山田 花子\r\n\n　佐藤 太郎　\r鈴木 一郎\n\n",
      [],
    );
    expect(parsed.names).toEqual(["山田 花子", "佐藤 太郎", "鈴木 一郎"]);
    expect(parsed.blankLineCount).toBe(1); // 末尾の空行は数えない
  });

  test("タブで区切られた列（Excelの姓・名）は、空白でつなぐ", () => {
    expect(parseNames("山田\t花子\n佐藤\t\t太郎\t", []).names).toEqual([
      "山田 花子",
      "佐藤 太郎",
    ]);
    expect(normalizeLine(" \t ")).toBe("");
  });

  test("入力の中や登録済みと同じ名前は知らせるが、登録はできる", () => {
    const parsed = parseNames("山田 花子\n佐藤 太郎\n山田 花子", ["佐藤 太郎"]);
    expect(parsed.names).toHaveLength(3);
    expect(parsed.duplicateNames).toEqual(["佐藤 太郎", "山田 花子"]);
    expect(canRegister(parsed)).toBe(true);
  });

  test("50文字までは登録でき、51文字は登録できない", () => {
    expect(canRegister(parseNames("あ".repeat(50), []))).toBe(true);
    const parsed = parseNames(`山田\n${"あ".repeat(51)}`, []);
    expect(parsed.tooLongNames).toEqual(["あ".repeat(51)]);
    expect(canRegister(parsed)).toBe(false);
  });

  test("「𠮷」のような字も1文字と数える（DBの文字数と同じ）", () => {
    expect(canRegister(parseNames("𠮷".repeat(50), []))).toBe(true);
    expect(canRegister(parseNames("𠮷".repeat(51), []))).toBe(false);
  });

  test("登録済みと合わせて100人までは登録でき、超えると登録できない", () => {
    const existing = Array.from({ length: 98 }, (_, i) => `園児${i}`);
    expect(canRegister(parseNames("A\nB", existing))).toBe(true);
    const parsed = parseNames("A\nB\nC", existing);
    expect(parsed.exceedsLimit).toBe(true);
    expect(canRegister(parsed)).toBe(false);
  });

  test("空行や空白だけでは登録できない", () => {
    const parsed = parseNames("\n 　\n\t\n", []);
    expect(parsed.names).toEqual([]);
    expect(canRegister(parsed)).toBe(false);
  });
});
