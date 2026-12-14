import { describe, expect, test } from "vitest";
import {
  countRemainingRequired,
  countSelectableChoices,
  groupByDate,
  parseSlotIds,
  toggleChoice,
} from "./choices";

describe("希望の付け外し", () => {
  test("押した順に、第1希望・第2希望…として加える", () => {
    let selected = toggleChoice([], "a", 3);
    selected = toggleChoice(selected, "c", 3);
    expect(toggleChoice(selected, "b", 3)).toEqual(["a", "c", "b"]);
  });

  test("選んだ枠をもう一度押すと外し、後ろの希望を繰り上げる", () => {
    expect(toggleChoice(["a", "b", "c"], "a", 3)).toEqual(["b", "c"]);
    expect(toggleChoice(["a", "b", "c"], "b", 3)).toEqual(["a", "c"]);
    expect(toggleChoice(["a"], "a", 3)).toEqual([]);
  });

  test("最大の希望数に達したら加えず、外すことはできる（境界）", () => {
    expect(toggleChoice(["a", "b"], "c", 3)).toEqual(["a", "b", "c"]);
    expect(toggleChoice(["a", "b", "c"], "d", 3)).toEqual(["a", "b", "c"]);
    expect(toggleChoice(["a", "b", "c"], "c", 3)).toEqual(["a", "b"]);
    expect(toggleChoice([], "a", 1)).toEqual(["a"]);
    expect(toggleChoice(["a"], "b", 1)).toEqual(["a"]);
  });

  test("同じ枠が二重に入ることはない", () => {
    const selected = toggleChoice(toggleChoice(["a"], "a", 3), "a", 3);
    expect(selected).toEqual(["a"]);
  });

  test("元の選択を変えない", () => {
    const selected = ["a", "b"];
    toggleChoice(selected, "a", 3);
    toggleChoice(selected, "c", 3);
    expect(selected).toEqual(["a", "b"]);
  });
});

test("必須の希望数まで、あと何件か", () => {
  expect(countRemainingRequired(0, 2)).toBe(2);
  expect(countRemainingRequired(1, 2)).toBe(1);
  expect(countRemainingRequired(2, 2)).toBe(0);
  expect(countRemainingRequired(3, 2)).toBe(0);
});

test("面談枠を日本時間の日付ごとにまとめる（UTCでは前日でも、日本時間の日付で分ける）", () => {
  const slot = (iso: string) => ({ startsAt: new Date(iso) });
  const groups = groupByDate([
    slot("2099-01-19T00:30:00+09:00"),
    slot("2099-01-19T14:00:00+09:00"),
    slot("2099-01-20T09:00:00+09:00"),
  ]);
  expect(groups.map(({ date, slots }) => [date, slots.length])).toEqual([
    ["2099-01-19", 2],
    ["2099-01-20", 1],
  ]);
});

describe("countSelectableChoices", () => {
  test("面談枠が最大の希望数より少なければ、枠の数までにする", () => {
    expect(countSelectableChoices(5, 3)).toBe(3);
    expect(countSelectableChoices(3, 3)).toBe(3);
    expect(countSelectableChoices(2, 6)).toBe(2);
  });
});

describe("parseSlotIds（E04〜E06）", () => {
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
  ];
  const rule = { selectableSlotIds: ids, requiredChoices: 1, maxChoices: 2 };

  test("必須〜最大の件数で、重複がなく、案件の枠だけなら、順序を保って受け付ける", () => {
    expect(parseSlotIds([ids[1]], rule)).toEqual([ids[1]]);
    expect(parseSlotIds([ids[2], ids[0]], rule)).toEqual([ids[2], ids[0]]);
  });

  test("件数が必須に満たない・最大を超える場合は拒否する", () => {
    expect(parseSlotIds([], rule)).toBeNull();
    expect(parseSlotIds(ids, rule)).toBeNull();
  });

  test("同じ枠の重複は拒否する", () => {
    expect(parseSlotIds([ids[0], ids[0]], rule)).toBeNull();
  });

  test("案件の枠でないIDや、IDの形でない値は拒否する", () => {
    const other = "44444444-4444-4444-8444-444444444444";
    expect(parseSlotIds([other], rule)).toBeNull();
    expect(parseSlotIds(["not-a-uuid"], rule)).toBeNull();
    expect(
      parseSlotIds("11111111-1111-4111-8111-111111111111", rule),
    ).toBeNull();
    expect(parseSlotIds(null, rule)).toBeNull();
    expect(parseSlotIds([1], rule)).toBeNull();
  });
});
