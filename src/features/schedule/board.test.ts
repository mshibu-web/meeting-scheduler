import { describe, expect, test } from "vitest";
import {
  describeChoices,
  formatAttentionReason,
  formatRank,
  getAttentionReason,
  getDropKind,
  listMoveTargets,
  planMove,
  rankOfSlot,
  summarizeSchedule,
  toPreferences,
  type ScheduleChild,
  type ScheduleSlot,
} from "./board";

// 枠 s1〜s4 は、それぞれ時間帯 s1〜s4（同じ名前）に1つずつ属する。
// A は s1→s2 を希望して s1、B は s2→s3 を希望して s2、
// C は s3 だけを希望したが入らず、D は未回答。
const slots: ScheduleSlot[] = ["s1", "s2", "s3", "s4"].map((id, index) => ({
  id,
  windowId: id,
  startsAt: new Date(Date.UTC(2099, 0, 19, 5, index * 20)),
  endsAt: new Date(Date.UTC(2099, 0, 19, 5, index * 20 + 15)),
}));

/** 時間帯（開始・終了の時刻は、どのテストでも使わない） */
const window = (id: string) => ({
  id,
  startsAt: new Date(Date.UTC(2099, 0, 19, 5)),
  endsAt: new Date(Date.UTC(2099, 0, 19, 6)),
});

function child(
  id: string,
  windowIds: string[],
  assignment: ScheduleChild["assignment"] = null,
): ScheduleChild {
  return {
    id,
    name: `園児${id}`,
    hasResponded: windowIds.length > 0,
    choices: windowIds.map(window),
    assignment,
  };
}
const auto = (slotId: string, choiceRank: number) => ({
  slotId,
  source: "auto" as const,
  choiceRank,
});

const A = child("A", ["s1", "s2"], auto("s1", 1));
const B = child("B", ["s2", "s3"], auto("s2", 1));
const C = child("C", ["s3"]);
const D = child("D", []);
const children = [A, B, C, D];

test("ドラッグした園児を枠に落としたときに起きること（移動・入れ替え・元の園児が要個別調整に）", () => {
  // A は s1、B は s2、C は要個別調整。
  expect(getDropKind(A, "s4", undefined)).toBe("move");
  expect(getDropKind(A, "s2", B)).toBe("swap");
  expect(getDropKind(C, "s4", undefined)).toBe("move");
  expect(getDropKind(C, "s1", A)).toBe("displace");
  // 今の枠に落としても、何も変わらない。
  expect(getDropKind(A, "s1", A)).toBeNull();
});

describe("調整の状況", () => {
  test("要個別調整の理由は、今の割り当てから具体的に求める（未回答・すべて埋まっている・空きがある）", () => {
    expect(getAttentionReason(A, children, slots)).toBeNull();
    expect(getAttentionReason(D, children, slots)).toEqual({
      kind: "unanswered",
    });
    // C の希望 s3 は空いている（手動の変更で空いた場合など）。
    expect(getAttentionReason(C, children, slots)).toEqual({
      kind: "has_empty",
      emptyCount: 1,
    });
    // s3 が埋まると、すべて埋まっている理由に変わる（手動の変更の後も最新になる）。
    const F = child("F", ["s4"], auto("s3", 1));
    expect(getAttentionReason(C, [...children, F], slots)).toEqual({
      kind: "all_taken",
      choiceCount: 1,
    });
    const G = child("G", ["s1", "s2"]);
    expect(formatAttentionReason(getAttentionReason(G, children, slots)!)).toBe(
      "希望した2つの時間帯の枠は、すべてほかの園児に割り当て済み",
    );
    expect(formatAttentionReason({ kind: "all_taken", choiceCount: 1 })).toBe(
      "希望した時間帯の枠は、すべてほかの園児に割り当て済み",
    );
    expect(formatAttentionReason({ kind: "has_empty", emptyCount: 2 })).toBe(
      "希望した時間帯に空きがあります（2枠）",
    );
    expect(formatAttentionReason({ kind: "unanswered" })).toBe("未回答");
  });

  test("回答の内容と、各希望の枠に今だれが入っているか（本人・ほかの園児・空き）", () => {
    const E = child("E", ["s2", "s1", "s4"], auto("s1", 2));
    const describe = (target: ScheduleChild, all: ScheduleChild[]) =>
      describeChoices(target, all, slots).map(({ rank, window, slots }) => ({
        rank,
        windowId: window.id,
        slots: slots.map(({ slot, occupant }) => [slot.id, occupant]),
      }));
    expect(describe(E, [A, B, E])).toEqual([
      {
        rank: 1,
        windowId: "s2",
        slots: [["s2", { id: "B", name: "園児B", choiceRank: 1 }]],
      },
      // A と E が同じ s1 にいる食い違いのデータ。後から読んだ E を示す。
      {
        rank: 2,
        windowId: "s1",
        slots: [["s1", { id: "E", name: "園児E", choiceRank: 2 }]],
      },
      { rank: 3, windowId: "s4", slots: [["s4", null]] },
    ]);
    expect(describe(D, children)).toEqual([]);
  });

  test("対象園児数・調整済み・要個別調整・空き枠・進み具合（切り捨て）・手動・希望外の数", () => {
    const manualOff = child("E", ["s1"], {
      slotId: "s4",
      source: "manual",
      choiceRank: null,
    });
    expect(summarizeSchedule([...children, manualOff], slots)).toEqual({
      targetCount: 5,
      assignedCount: 3,
      attentionCount: 2,
      emptySlotCount: 1,
      progressRate: 60,
      manualCount: 1,
      offPreferenceCount: 1,
      isConsistent: true,
    });
    // 2/3 人は 66%。全員が決まるまで 100% にしない。対象がいなければ null。
    expect(summarizeSchedule([A, B, C], slots).progressRate).toBe(66);
    expect(summarizeSchedule([A, B], slots).progressRate).toBe(100);
    expect(summarizeSchedule([], slots).progressRate).toBeNull();
  });

  test("同じ枠に2人・同じ園児が2回・案件にない枠があれば、食い違いとして確定させない", () => {
    const sameSlot = child("E", ["s1"], auto("s1", 1));
    expect(summarizeSchedule([A, sameSlot], slots).isConsistent).toBe(false);
    expect(summarizeSchedule([A, A], slots).isConsistent).toBe(false);
    const unknownSlot = child("E", ["x"], auto("x", 1));
    expect(summarizeSchedule([unknownSlot], slots).isConsistent).toBe(false);
    expect(summarizeSchedule(children, slots).isConsistent).toBe(true);
  });

  test("希望順位の表示。希望外は文字で示す", () => {
    expect(formatRank(2)).toBe("第2希望");
    expect(formatRank(null)).toBe("希望外");
  });
});

test("自動調整には回答済みの園児の希望だけを渡す（未回答の園児は自動で割り当てない、E10）", () => {
  expect(toPreferences(children, slots)).toEqual([
    { childId: "A", choices: [["s1"], ["s2"]] },
    { childId: "B", choices: [["s2"], ["s3"]] },
    { childId: "C", choices: [["s3"]] },
  ]);
});

describe("手動の変更（入れ替えと、双方の希望順位）", () => {
  test("空き枠へ移す：希望の枠なら合意は不要、希望外なら合意が必要", () => {
    expect(planMove(children, slots, "C", "s3")).toEqual([
      {
        childId: "C",
        name: "園児C",
        fromSlotId: null,
        toSlotId: "s3",
        fromRank: null,
        toRank: 1,
        isOffPreference: false,
      },
    ]);
    const [move] = planMove(children, slots, "C", "s4")!;
    expect(move).toMatchObject({ toRank: null, isOffPreference: true });
  });

  test("埋まっている枠へ移すと入れ替え、双方の移る前・後の希望順位を示す", () => {
    // A（s1・第1希望）を s2 へ。B（s2・第1希望）は s1 へ移るが、B は s1 を希望していない。
    expect(planMove(children, slots, "A", "s2")).toEqual([
      {
        childId: "A",
        name: "園児A",
        fromSlotId: "s1",
        toSlotId: "s2",
        fromRank: 1,
        toRank: 2,
        isOffPreference: false,
      },
      {
        childId: "B",
        name: "園児B",
        fromSlotId: "s2",
        toSlotId: "s1",
        fromRank: 1,
        toRank: null,
        isOffPreference: true,
      },
    ]);
  });

  test("入れ替えで双方とも希望の枠なら、合意は不要", () => {
    const P = child("P", ["s1", "s2"], auto("s1", 1));
    const Q = child("Q", ["s2", "s1"], auto("s2", 1));
    const moves = planMove([P, Q], slots, "P", "s2")!;
    expect(moves.map((m) => [m.childId, m.toRank, m.isOffPreference])).toEqual([
      ["P", 2, false],
      ["Q", 2, false],
    ]);
  });

  test("割り当てのない園児が埋まっている枠へ移ると、元の園児は割り当てなし（要個別調整）になる", () => {
    const moves = planMove(children, slots, "D", "s1")!;
    expect(
      moves.map((m) => [m.childId, m.toSlotId, m.isOffPreference]),
    ).toEqual([
      ["D", "s1", true],
      ["A", null, false],
    ]);
  });

  test("割り当てを外す。今と同じ枠・いない園児は変更なし（null）", () => {
    expect(planMove(children, slots, "A", null)).toEqual([
      expect.objectContaining({ childId: "A", toSlotId: null, fromRank: 1 }),
    ]);
    expect(planMove(children, slots, "A", "s1")).toBeNull();
    expect(planMove(children, slots, "C", null)).toBeNull();
    expect(planMove(children, slots, "X", "s1")).toBeNull();
  });
});

test("移る先の候補は、希望の枠（希望順）とそれ以外（時刻順）に分け、今の枠は除く", () => {
  const E = child("E", ["s3", "s1"], auto("s3", 1));
  const { preferred, others } = listMoveTargets(E, slots);
  expect(preferred.map((slot) => slot.id)).toEqual(["s1"]);
  expect(others.map((slot) => slot.id)).toEqual(["s2", "s4"]);
});

describe("1つの時間帯に複数の枠がある場合", () => {
  // 時間帯 w1 に枠 t1・t2、時間帯 w2 に枠 t3。
  const windowSlots: ScheduleSlot[] = [
    ["t1", "w1"],
    ["t2", "w1"],
    ["t3", "w2"],
  ].map(([id, windowId], index) => ({
    id,
    windowId,
    startsAt: new Date(Date.UTC(2099, 0, 19, 5, index * 20)),
    endsAt: new Date(Date.UTC(2099, 0, 19, 5, index * 20 + 15)),
  }));
  const P = child("P", ["w2", "w1"], auto("t3", 1));
  const Q = child("Q", ["w1"], auto("t1", 1));
  const R = child("R", ["w1"]);

  test("枠の希望順位は、枠が属する時間帯の順位になる", () => {
    expect(rankOfSlot(P, windowSlots[0])).toBe(2);
    expect(rankOfSlot(P, windowSlots[1])).toBe(2);
    expect(rankOfSlot(P, windowSlots[2])).toBe(1);
    expect(rankOfSlot(Q, windowSlots[2])).toBeNull();
  });

  test("自動調整には、希望ごとに時間帯の中の枠をまとめて渡す", () => {
    expect(toPreferences([P, Q, R], windowSlots)).toEqual([
      { childId: "P", choices: [["t3"], ["t1", "t2"]] },
      { childId: "Q", choices: [["t1", "t2"]] },
      { childId: "R", choices: [["t1", "t2"]] },
    ]);
  });

  test("要個別調整の理由は、希望した時間帯の空き枠の数で示す", () => {
    expect(getAttentionReason(R, [P, Q, R], windowSlots)).toEqual({
      kind: "has_empty",
      emptyCount: 1,
    });
    const S = child("S", ["w1"], auto("t2", 1));
    expect(getAttentionReason(R, [P, Q, R, S], windowSlots)).toEqual({
      kind: "all_taken",
      choiceCount: 1,
    });
  });

  test("回答の内容は、時間帯ごとに中の枠と今の割り当てを示す", () => {
    const [first] = describeChoices(R, [P, Q, R], windowSlots);
    expect(first.window.id).toBe("w1");
    expect(
      first.slots.map(({ slot, occupant }) => [slot.id, occupant?.id ?? null]),
    ).toEqual([
      ["t1", "Q"],
      ["t2", null],
    ]);
  });

  test("同じ時間帯の別の枠へは、希望どおりのまま移れる。時間帯の外は希望外", () => {
    const [same] = planMove([P, Q, R], windowSlots, "Q", "t2")!;
    expect(same).toMatchObject({ toRank: 1, isOffPreference: false });
    const [outside] = planMove([P, Q, R], windowSlots, "R", "t3")!;
    expect(outside).toMatchObject({ toRank: null, isOffPreference: true });
  });

  test("移る先の候補は、希望した時間帯の枠（希望順、同じ時間帯は時刻順）とそれ以外", () => {
    const T = child("T", ["w2", "w1"]);
    const { preferred, others } = listMoveTargets(T, windowSlots);
    expect(preferred.map((slot) => slot.id)).toEqual(["t3", "t1", "t2"]);
    expect(others).toEqual([]);
    const moved = listMoveTargets(Q, windowSlots);
    expect(moved.preferred.map((slot) => slot.id)).toEqual(["t2"]);
    expect(moved.others.map((slot) => slot.id)).toEqual(["t3"]);
  });
});
