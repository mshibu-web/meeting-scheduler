import { expect, test } from "vitest";
import { UNAVAILABLE_TITLE } from "./messages";
import { toSubmitError } from "./submit-errors";

test("締切後の送信（E07）は、受付終了の文にし、画面を更新する", () => {
  expect(toSubmitError("deadline_passed")).toEqual({
    message: "回答の受付は終了しました。",
    isKnown: true,
    shouldRefresh: true,
  });
});

test("使えないURLは、理由を推測させない共通の文言にし、画面を更新する", () => {
  expect(toSubmitError("link_unavailable")).toEqual({
    message: UNAVAILABLE_TITLE,
    isKnown: true,
    shouldRefresh: true,
  });
});

test("件数・枠の誤りは、選び直しを案内し、選んだ内容は画面に残す", () => {
  for (const code of ["invalid_choice_count", "invalid_choices"]) {
    const result = toSubmitError(code);
    expect(result.message).toContain("もう一度選んでください");
    expect(result.shouldRefresh).toBe(false);
  }
});

test("決まったコード以外は、詳細を出さずに共通の文にする", () => {
  const result = toSubmitError("23505: duplicate key value (山田 花子)");
  expect(result.message).toBe(
    "送信できませんでした。通信状況を確認して、もう一度お試しください。",
  );
  expect(result.isKnown).toBe(false);
  expect(result.message).not.toContain("山田");
});
