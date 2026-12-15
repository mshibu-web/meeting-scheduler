import { describe, expect, test } from "vitest";
import { fromJst } from "@/domain/datetime/jst";
import {
  validateDeadlineExtension,
  validateEventNames,
} from "./running-settings";

describe("受付開始後の面談名・クラス名の修正", () => {
  test("前後の空白を除いて返す", () => {
    expect(
      validateEventNames({ title: " 個人面談 ", className: "ひまわり組" }),
    ).toEqual({ names: { title: "個人面談", className: "ひまわり組" } });
  });

  test("空欄・長すぎる名前・形の違う入力は、項目ごとに誤りを返す", () => {
    expect(
      validateEventNames({ title: " ", className: "あ".repeat(51) }),
    ).toEqual({
      errors: {
        title: "面談名を入力してください。",
        className: "クラス名は50文字以内で入力してください。",
      },
    });
    expect(validateEventNames(null)).toHaveProperty("errors");
    expect(
      validateEventNames({ title: "あ".repeat(100), className: "組" }),
    ).toHaveProperty("names");
  });
});

describe("回答締切の延長", () => {
  const currentDeadline = fromJst("2027-01-12", "17:00");
  const firstSlotAt = fromJst("2027-01-18", "14:00");
  const extend = (input: string, now = fromJst("2027-01-12", "09:00")) =>
    validateDeadlineExtension(input, { currentDeadline, firstSlotAt }, now);

  test("今の締切より後で、最初の面談枠より前なら延長できる（境界）", () => {
    expect(extend("2027-01-12T17:05")).toEqual({
      deadline: fromJst("2027-01-12", "17:05"),
    });
    expect(extend("2027-01-18T13:55")).toHaveProperty("deadline");
    expect(extend("2027-01-12T17:00")).toEqual({
      error: "今の回答締切より後の日時にしてください。",
    });
    expect(extend("2027-01-18T14:00")).toEqual({
      error: "回答締切は、最初の面談枠より前にしてください。",
    });
  });

  test("締切を過ぎた後も延長できるが、現在より後に限る", () => {
    const now = fromJst("2027-01-13", "10:00");
    expect(extend("2027-01-13T10:05", now)).toHaveProperty("deadline");
    expect(extend("2027-01-13T10:00", now)).toEqual({
      error: "回答締切は、現在より後にしてください。",
    });
  });

  test.each(["", "2027-01-13T", "2027-02-30T10:00", "2027-01-13T10:03"])(
    "日時の形が正しくなければ延長できない：%j",
    (input) => {
      expect(extend(input)).toEqual({
        error: "回答締切は、正しい日時を5分単位で入力してください。",
      });
    },
  );
});
