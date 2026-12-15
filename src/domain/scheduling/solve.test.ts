import { describe, expect, test } from "vitest";
import { sortByLottery } from "./lottery";
import { solveSchedule, type ChildPreference } from "./solve";

/**
 * { A: "1 2" } は「Aの第1希望が枠1、第2希望が枠2」を表す。
 * { A: "1,2 3" } は「第1希望が枠1・2の時間帯、第2希望が枠3の時間帯」を表す。
 */
function prefer(choices: Record<string, string>): ChildPreference[] {
  return Object.entries(choices).map(([childId, text]) => ({
    childId,
    choices: text
      .split(" ")
      .filter(Boolean)
      .map((group) => group.split(",")),
  }));
}

/** 園児ごとの、割り当てられた希望順位（割り当てなしは含めない）。 */
function ranksByChild(preferences: ChildPreference[], seed: string) {
  const { assignments } = solveSchedule(preferences, seed);
  return Object.fromEntries(assignments.map((a) => [a.childId, a.choiceRank]));
}

function slotsByChild(preferences: ChildPreference[], seed = "seed") {
  const { assignments } = solveSchedule(preferences, seed);
  return Object.fromEntries(assignments.map((a) => [a.childId, a.slotId]));
}

/** 毎回同じ値が出る乱数（テスト専用）。失敗したときに再現できるようにする。 */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

/**
 * ランダムな希望。面談枠を、1〜windowSize 枠ずつの希望時間帯に分け、
 * 各園児は時間帯をいくつか選んで順位を付ける（windowSize が1なら、枠ごとの希望と同じ）。
 */
function randomPreferences(
  random: () => number,
  size: {
    children: number;
    slots: number;
    maxChoices: number;
    windowSize?: number;
  },
): ChildPreference[] {
  const windows: string[][] = [];
  for (let next = 0; next < size.slots;) {
    const length = 1 + Math.floor(random() * (size.windowSize ?? 1));
    windows.push(
      Array.from(
        { length: Math.min(length, size.slots - next) },
        (_, i) => `slot-${next + i}`,
      ),
    );
    next += length;
  }
  return Array.from({ length: size.children }, (_, i) => ({
    childId: `child-${i}`,
    choices: shuffle(windows, random).slice(
      0,
      1 + Math.floor(random() * size.maxChoices),
    ),
  }));
}

describe("希望の状況ごとの結果（requirements.md 8.3）", () => {
  test("全員の第1希望が異なれば、全員が第1希望になる", () => {
    const result = solveSchedule(
      prefer({ A: "1 2", B: "2 3", C: "3 1" }),
      "seed",
    );
    expect(result).toEqual({
      assignments: [
        { childId: "A", slotId: "1", choiceRank: 1 },
        { childId: "B", slotId: "2", choiceRank: 1 },
        { childId: "C", slotId: "3", choiceRank: 1 },
      ],
      unassignedChildIds: [],
      rankTotal: 3,
    });
  });

  test("全員の第1希望が同じでも、重複なく全員を割り当てる", () => {
    const result = solveSchedule(
      prefer({ A: "1 2 3", B: "1 2 3", C: "1 2 3" }),
      "seed",
    );
    expect(result.assignments.map((a) => a.slotId).sort()).toEqual([
      "1",
      "2",
      "3",
    ]);
    expect(result.rankTotal).toBe(6);
  });

  test("要件の調整例：3人全員を割り当てる", () => {
    expect(
      slotsByChild(
        prefer({ A: "14:00 14:15 14:30", B: "14:00 14:15", C: "14:15" }),
      ),
    ).toEqual({ A: "14:30", B: "14:00", C: "14:15" });
  });

  test("人数が同じなら、希望順位の合計が小さい方を選ぶ", () => {
    // A=枠1・B=枠3 なら合計4（1+2+1）、A=枠2・B=枠1 なら合計5（3+1+1）。
    for (let i = 0; i < 50; i++) {
      const result = solveSchedule(
        prefer({ A: "1 9 2", B: "1 3", C: "9" }),
        `seed-${i}`,
      );
      expect(result.rankTotal).toBe(4);
      expect(result.assignments.map((a) => a.slotId)).toEqual(["1", "3", "9"]);
    }
  });

  test("人数と希望順位の合計が同じなら、回答した希望の件数が多い園児を優先する", () => {
    // 枠a〜cを6人が希望。人数3・順位の合計4になる組み合わせのうち、
    // 3件回答した江口が a（第1希望）に入る組み合わせを、1件だけの3人より優先する。
    const preferences = prefer({
      aoki: "a",
      ishii: "a",
      ueda: "a",
      eguchi: "a b c",
      ono: "b c",
      kato: "b",
    });
    for (let i = 0; i < 50; i++) {
      const result = solveSchedule(preferences, `seed-${i}`);
      expect(slotsByChild(preferences, `seed-${i}`)).toEqual({
        eguchi: "a",
        kato: "b",
        ono: "c",
      });
      expect(result.rankTotal).toBe(4);
    }
  });

  test("回答した希望の件数より、希望順位の合計を優先する", () => {
    // 枠1は、3件回答した H の第1希望でもあるため H が入る（同点なら件数の多い H）。
    // A（2件）を第2希望の枠2に入れると、1件だけの C は外れるが、順位の合計が4から5に増える。
    // 件数を優先すれば A を入れたいが、順位の合計を優先して入れない。
    const preferences = prefer({
      A: "1 2",
      H: "1 3 4",
      C: "2",
      D: "3",
      E: "4",
    });
    for (let i = 0; i < 50; i++) {
      const result = solveSchedule(preferences, `seed-${i}`);
      expect(slotsByChild(preferences, `seed-${i}`)).toEqual({
        H: "1",
        C: "2",
        D: "3",
        E: "4",
      });
      expect(result.rankTotal).toBe(4);
    }
  });

  test("回答した希望の件数より、割り当て人数を優先する", () => {
    // A（3件）を枠1に入れると、枠1だけを希望する B が入れず2人になる。A を枠2・3に入れれば3人。
    // A は第1希望に入れないが、人数を優先する。
    for (let i = 0; i < 50; i++) {
      const result = solveSchedule(
        prefer({ A: "1 2 3", B: "1", C: "2" }),
        `seed-${i}`,
      );
      expect(result.assignments).toHaveLength(3);
      expect(
        slotsByChild(prefer({ A: "1 2 3", B: "1", C: "2" }), `seed-${i}`),
      ).toEqual({ A: "3", B: "1", C: "2" });
    }
  });

  test("希望順位の合計より、割り当て人数を優先する", () => {
    // Aを第1希望にするとBが入れない。Aが第5希望まで下がれば、5人全員が入る。
    expect(slotsByChild(prefer({ A: "1 2 3 4 5", B: "1" })).B).toBe("1");
    expect(
      slotsByChild(prefer({ A: "1 2 3 4 5", B: "1", C: "2", D: "3", E: "4" })),
    ).toEqual({ A: "5", B: "1", C: "2", D: "3", E: "4" });
  });

  test("枠が足りない場合、入れない園児は要個別調整になる", () => {
    const result = solveSchedule(
      prefer({ A: "1 2", B: "1 2", C: "2 1" }),
      "seed",
    );
    expect(result.assignments).toHaveLength(2);
    expect(result.unassignedChildIds).toHaveLength(1);
  });

  test("空き枠があっても、希望していない枠には割り当てない", () => {
    const result = solveSchedule(prefer({ A: "1", B: "1", C: "2 3 4" }), "s");
    expect(result.assignments).toHaveLength(2);
    expect(["A", "B"]).toContain(result.unassignedChildIds[0]);
  });

  test("未回答者がいても割り当てず、他の園児の結果は変わらない", () => {
    const answered = prefer({ A: "1 2", B: "1 2", C: "2 3" });
    for (let i = 0; i < 20; i++) {
      const before = solveSchedule(answered, `seed-${i}`);
      const after = solveSchedule(
        [...answered, { childId: "未回答", choices: [] }],
        `seed-${i}`,
      );
      expect(after.assignments).toEqual(before.assignments);
      expect(after.unassignedChildIds).toEqual(["未回答"]);
    }
  });

  test("同じ時間帯の枠は同じ希望順位として扱い、希望した時間帯の中で全員を割り当てる", () => {
    // 3人とも第1希望は枠1〜3の時間帯。全員が第1希望に入る。
    const preferences = prefer({ A: "1,2,3", B: "1,2,3 4", C: "1,2,3" });
    for (let i = 0; i < 20; i++) {
      expect(ranksByChild(preferences, `seed-${i}`)).toEqual({
        A: 1,
        B: 1,
        C: 1,
      });
    }
  });

  test("時間帯の枠が足りなければ、別の希望時間帯に回して人数を最大にする", () => {
    // 枠1・2の時間帯を A・B・C が第1希望。B だけが第2希望（枠3）を持つため、
    // B を第2希望に回すと4人全員が入る（人数の最大化が最優先）。
    const preferences = prefer({ A: "1,2", B: "1,2 3", C: "1,2", D: "4" });
    for (let i = 0; i < 20; i++) {
      expect(ranksByChild(preferences, `seed-${i}`)).toEqual({
        A: 1,
        B: 2,
        C: 1,
        D: 1,
      });
    }
  });

  test("空き枠があっても、希望した時間帯の外には割り当てない", () => {
    // 枠1・2の時間帯を3人が希望。枠3は空くが、だれも希望していないため使わない。
    const preferences = prefer({ A: "1,2", B: "1,2", C: "1,2", D: "3" });
    for (let i = 0; i < 20; i++) {
      const result = solveSchedule(preferences, `seed-${i}`);
      expect(result.assignments).toHaveLength(3);
      expect(result.unassignedChildIds).toHaveLength(1);
      for (const { slotId, childId } of result.assignments) {
        expect(childId === "D" ? ["3"] : ["1", "2"]).toContain(slotId);
      }
    }
  });

  test("対象者がいなければ、空の結果になる", () => {
    expect(solveSchedule([], "seed")).toEqual({
      assignments: [],
      unassignedChildIds: [],
      rankTotal: 0,
    });
  });
});

describe("総当たりの答えとの一致", () => {
  type Outcome = { slotIds: (string | null)[]; score: number[] };

  /**
   * すべての割り当て方を調べ、「未割り当て人数→順位の合計→割り当てなしの園児の回答件数の合計
   * →くじ順の順位」が最小のものを選ぶ。
   */
  function searchAll(preferences: ChildPreference[], seed: string) {
    const children = sortByLottery(preferences, seed);
    let best: Outcome | null = null;

    function visit(chosen: (string | null)[]) {
      if (chosen.length < children.length) {
        for (const slotId of children[chosen.length].choices.flat()) {
          if (!chosen.includes(slotId)) visit([...chosen, slotId]);
        }
        visit([...chosen, null]);
        return;
      }
      const ranks = chosen.map((slotId, i) =>
        slotId === null
          ? Infinity
          : children[i].choices.findIndex((group) => group.includes(slotId)) +
            1,
      );
      const assigned = ranks.filter((rank) => rank !== Infinity);
      const score = [
        ranks.length - assigned.length,
        assigned.reduce((sum, rank) => sum + rank, 0),
        children.reduce(
          (sum, child, i) =>
            chosen[i] === null ? sum + child.choices.length : sum,
          0,
        ),
        ...ranks,
      ];
      if (best === null || isSmaller(score, best.score)) {
        best = { slotIds: chosen, score };
      }
    }
    visit([]);
    return { children, best: best! as Outcome };
  }

  /**
   * 園児ごとの希望順位。同じ時間帯の中のどの枠になるかは結果の良さに関わらないため、
   * 枠ではなく希望順位で比べる（だれが何番目の希望に入るかは、くじまで含めて1通りに決まる）。
   */
  function solveByBruteForce(preferences: ChildPreference[], seed: string) {
    const { children, best } = searchAll(preferences, seed);
    return Object.fromEntries(
      children.flatMap(({ childId }, i) =>
        best.slotIds[i] === null ? [] : [[childId, best.score[3 + i]]],
      ),
    );
  }

  function isSmaller(a: number[], b: number[]): boolean {
    const i = a.findIndex((value, index) => value !== b[index]);
    return i !== -1 && a[i] < b[i];
  }

  // windowSize 1：枠ごとの希望（希望時間帯に1枠だけ）。3：1つの時間帯に1〜3枠。
  test.each([1, 3])(
    "回答件数の優先は、割り当て人数と希望順位の合計を変えない（回答件数を考えない場合の最適値と一致、時間帯の枠数 最大%i）",
    (windowSize) => {
      const random = createRandom(4);
      for (let i = 0; i < 500; i++) {
        const preferences = randomPreferences(random, {
          children: 1 + Math.floor(random() * 6),
          slots: 2 + Math.floor(random() * 6),
          maxChoices: 4,
          windowSize,
        });
        const { best } = searchAll(preferences, `seed-${i}`);
        const result = solveSchedule(preferences, `seed-${i}`);
        // best.score の先頭2つは、回答件数より上位の「未割り当て人数」と「順位の合計」。
        expect([result.unassignedChildIds.length, result.rankTotal]).toEqual(
          best.score.slice(0, 2),
        );
      }
    },
  );

  test.each([1, 3])(
    "ランダムな500通りの希望で、だれが何番目の希望に入るかが常に一致する（時間帯の枠数 最大%i）",
    (windowSize) => {
      const random = createRandom(1);
      for (let i = 0; i < 500; i++) {
        const preferences = randomPreferences(random, {
          children: 1 + Math.floor(random() * 6),
          slots: 2 + Math.floor(random() * 6),
          maxChoices: 4,
          windowSize,
        });
        expect(ranksByChild(preferences, `seed-${i}`)).toEqual(
          solveByBruteForce(preferences, `seed-${i}`),
        );
        // 割り当ては、必ず希望した時間帯の枠で、1つの枠に1人まで。
        const { assignments } = solveSchedule(preferences, `seed-${i}`);
        for (const { childId, slotId, choiceRank } of assignments) {
          const child = preferences.find((p) => p.childId === childId)!;
          expect(child.choices[choiceRank - 1]).toContain(slotId);
        }
        expect(new Set(assignments.map((a) => a.slotId)).size).toBe(
          assignments.length,
        );
      }
    },
  );
});

describe("再現性と公平性", () => {
  const crowded = { children: 25, slots: 20, maxChoices: 5 };

  test("同じシードなら、何度実行しても同じ結果になる", () => {
    const preferences = randomPreferences(createRandom(2), crowded);
    const first = solveSchedule(preferences, "seed");
    for (let i = 0; i < 10; i++) {
      expect(solveSchedule(preferences, "seed")).toEqual(first);
    }
  });

  test("回答順を入れ替えても、同じ結果になる", () => {
    const random = createRandom(3);
    const preferences = randomPreferences(random, crowded);
    const original = solveSchedule(preferences, "seed");
    for (let i = 0; i < 30; i++) {
      expect(solveSchedule(shuffle(preferences, random), "seed")).toEqual(
        original,
      );
    }
  });

  test("園児が減っても、残りの園児のくじの順番は変わらない", () => {
    const children = prefer({ A: "", B: "", C: "", D: "", E: "" });
    const order = sortByLottery(children, "seed").map((c) => c.childId);
    const withoutC = sortByLottery(
      children.filter((c) => c.childId !== "C"),
      "seed",
    ).map((c) => c.childId);
    expect(withoutC).toEqual(order.filter((id) => id !== "C"));
  });

  test("同じ条件の園児は、当選確率が偏らない", () => {
    const trials = 3000;
    const wins: Record<string, number> = { A: 0, B: 0, C: 0 };
    for (let i = 0; i < trials; i++) {
      const winners = slotsByChild(
        prefer({ A: "1", B: "1", C: "1" }),
        `seed-${i}`,
      );
      for (const childId of Object.keys(winners)) wins[childId]++;
    }
    // 3人で1枠なので約3分の1。偶然のずれ（標準偏差は約0.9%）の範囲として±4%まで認める。
    for (const count of Object.values(wins)) {
      expect(count / trials).toBeGreaterThan(1 / 3 - 0.04);
      expect(count / trials).toBeLessThan(1 / 3 + 0.04);
    }
  });
});

describe("処理時間", () => {
  test.each([
    ["想定規模（25人）", { children: 25, slots: 45, maxChoices: 5 }],
    ["枠が不足する25人", { children: 25, slots: 20, maxChoices: 5 }],
    ["上限（100人・300枠）", { children: 100, slots: 300, maxChoices: 5 }],
    ["上限で希望が集中", { children: 100, slots: 80, maxChoices: 5 }],
    [
      "希望時間帯で想定規模（25人・1時間帯3枠）",
      { children: 25, slots: 45, maxChoices: 5, windowSize: 3 },
    ],
    [
      "希望時間帯で上限（100人・300枠・1時間帯6枠）",
      { children: 100, slots: 300, maxChoices: 5, windowSize: 6 },
    ],
    [
      "希望時間帯で希望が集中（100人・80枠・1時間帯6枠）",
      { children: 100, slots: 80, maxChoices: 5, windowSize: 6 },
    ],
  ])("%s：5秒以内に、重複も希望外もなく調整する", (_, size) => {
    const preferences = randomPreferences(createRandom(4), size);
    const startedAt = performance.now();
    const result = solveSchedule(preferences, "seed");
    expect(performance.now() - startedAt).toBeLessThan(5000);

    const slotIds = result.assignments.map((a) => a.slotId);
    expect(new Set(slotIds).size).toBe(slotIds.length);
    for (const { childId, slotId, choiceRank } of result.assignments) {
      const child = preferences.find((p) => p.childId === childId)!;
      expect(child.choices[choiceRank - 1]).toContain(slotId);
    }
    expect(result.assignments.length + result.unassignedChildIds.length).toBe(
      size.children,
    );
  });
});

describe("誤った入力", () => {
  test.each([
    ["シードが空", prefer({ A: "1" }), ""],
    ["園児の重複", [...prefer({ A: "1" }), ...prefer({ A: "2" })], "seed"],
    ["同じ枠を重ねて希望", prefer({ A: "1 1" }), "seed"],
    ["同じ枠を別の時間帯に重ねて希望", prefer({ A: "1,2 2,3" }), "seed"],
    ["面談枠のない希望", [{ childId: "A", choices: [[]] }], "seed"],
  ])("%sは拒否する", (_, preferences, seed) => {
    expect(() => solveSchedule(preferences, seed)).toThrow();
  });
});
