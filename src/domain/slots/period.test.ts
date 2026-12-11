import { describe, expect, test } from "vitest";
import {
  applyTimes,
  findDaysWithOtherTimes,
  inferPeriod,
  reflectPeriod,
  type Period,
} from "./period";

const TIMES = { startTime: "14:00", endTime: "17:00" };

// 2027-01-18は月曜日、23・24日は土日
const day = (date: string, note = "設定済み") => ({ date, note, ...TIMES });

function reflect(
  dates: string[],
  from: string,
  to: string,
  options: {
    skipWeekends?: boolean;
    skipHolidays?: boolean;
    excluded?: string[];
    times?: [string, string];
  } = {},
) {
  const [startTime, endTime] = options.times ?? ["14:00", "17:00"];
  const period: Period = {
    from: from && `2027-01-${from}`,
    to: to && `2027-01-${to}`,
    skipWeekends: options.skipWeekends ?? true,
    skipHolidays: options.skipHolidays ?? true,
    startTime,
    endTime,
  };
  const result = reflectPeriod(
    dates.map((date) => day(`2027-01-${date}`)),
    period,
    (options.excluded ?? []).map((date) => `2027-01-${date}`),
    (date) => day(date, "新規"),
  );
  if ("error" in result) return result.error;
  const show = ({ date, note }: ReturnType<typeof day>) =>
    date.slice(8) + (note === "新規" ? "新" : "");
  return {
    days: result.days.map(show).join(" "),
    removed: result.removed.map(show).join(" "),
  };
}

describe("実施日を面談期間に合わせる", () => {
  test("最初は、期間内の日をすべて作る", () => {
    expect(reflect([], "18", "20")).toEqual({
      days: "18新 19新 20新",
      removed: "",
    });
  });

  test("延長すると新しい日を足し、既存の設定を保つ", () => {
    expect(reflect(["19", "20"], "18", "21")).toEqual({
      days: "18新 19 20 21新",
      removed: "",
    });
  });

  test("短縮すると期間外の日を取り除き、残りの設定を保つ", () => {
    expect(reflect(["18", "19", "20", "21"], "19", "20")).toEqual({
      days: "19 20",
      removed: "18 21",
    });
  });

  test("期間をまるごとずらすと、すべて入れ替わる", () => {
    expect(reflect(["18", "19"], "20", "21")).toEqual({
      days: "20新 21新",
      removed: "18 19",
    });
  });

  test("同じ期間なら何も変わらず、誤りにもならない", () => {
    expect(reflect(["18", "19"], "18", "19")).toEqual({
      days: "18 19",
      removed: "",
    });
  });

  test("土日を除く設定を変えると、土日を足す・取り除く", () => {
    expect(reflect(["22", "25"], "22", "25", { skipWeekends: false })).toEqual({
      days: "22 23新 24新 25",
      removed: "",
    });
    expect(reflect(["22", "23", "24", "25"], "22", "25")).toEqual({
      days: "22 25",
      removed: "23 24",
    });
  });

  test("個別に外した日は、期間を変えても復活しない", () => {
    expect(reflect(["18", "20"], "18", "21", { excluded: ["19"] })).toEqual({
      days: "18 20 21新",
      removed: "",
    });
  });

  test("日付が未入力・重複の実施日も、失わずに扱う", () => {
    expect(
      reflectPeriod(
        [day(""), day("2027-01-18"), day("2027-01-18")],
        {
          from: "2027-01-18",
          to: "2027-01-18",
          skipWeekends: true,
          skipHolidays: true,
          ...TIMES,
        },
        [],
        day,
      ),
    ).toEqual({
      days: [day("2027-01-18"), day("2027-01-18")],
      removed: [day("")],
      kept: [day("2027-01-18"), day("2027-01-18")],
    });
  });

  test.each([
    ["初日が未入力", "", "20", {}, "missing-date"],
    ["最終日が未入力", "18", "", {}, "missing-date"],
    ["存在しない日", "18", "32", {}, "missing-date"],
    ["前後が逆", "20", "18", {}, "end-before-start"],
    ["土日だけ", "23", "24", {}, "no-days"],
    ["すべて外した日", "19", "19", { excluded: ["19"] }, "no-days"],
  ])("期間の誤り：%s", (_name, from, to, options, code) => {
    expect(reflect(["18"], from, to, options)).toBe(code);
  });

  test.each([
    ["開始が未入力", ["", "17:00"], "missing-time"],
    ["終了が途中まで", ["14:00", "17:"], "missing-time"],
    ["開始と終了が同じ", ["14:00", "14:00"], "end-not-after-start-time"],
    ["開始が終了より後", ["17:00", "14:00"], "end-not-after-start-time"],
  ] as const)("時間帯の誤り：%s", (_name, times, code) => {
    expect(reflect(["18"], "18", "19", { times: [...times] })).toBe(code);
    // 足す日がなくても、反映する時間帯として誤りにする
    expect(reflect(["18"], "18", "18", { times: [...times] })).toBe(code);
  });

  test("足す日の時刻は時間帯に合わせ、既存の日には使わない", () => {
    const result = reflectPeriod(
      [{ date: "2027-01-18", startTime: "09:00", endTime: "12:00" }],
      {
        from: "2027-01-18",
        to: "2027-01-19",
        skipWeekends: true,
        skipHolidays: true,
        startTime: "13:00",
        endTime: "16:00",
      },
      [],
      (date) => ({ date, startTime: "13:00", endTime: "16:00" }),
    );
    expect(result).toMatchObject({
      days: [
        { date: "2027-01-18", startTime: "09:00", endTime: "12:00" },
        { date: "2027-01-19", startTime: "13:00", endTime: "16:00" },
      ],
      removed: [],
    });
  });

  test("すべてに適用すると、残す日の開始・終了だけを変え、除外時間は保つ", () => {
    const breaks = [{ startTime: "10:00", endTime: "10:30" }];
    const existing = [
      { date: "2027-01-17", startTime: "09:00", endTime: "12:00", breaks },
      { date: "2027-01-18", startTime: "09:00", endTime: "12:00", breaks },
    ];
    const result = reflectPeriod(
      existing,
      {
        from: "2027-01-18",
        to: "2027-01-19",
        skipWeekends: true,
        skipHolidays: true,
        startTime: "13:00",
        endTime: "16:00",
      },
      [],
      (date) => ({ date, startTime: "13:00", endTime: "16:00", breaks: [] }),
      { applyTimesToAll: true },
    );
    expect(result).toEqual({
      days: [
        { date: "2027-01-18", startTime: "13:00", endTime: "16:00", breaks },
        {
          date: "2027-01-19",
          startTime: "13:00",
          endTime: "16:00",
          breaks: [],
        },
      ],
      // 取り除く日・残す日は、時間帯を使う前の設定で返す
      removed: [existing[0]],
      kept: [existing[1]],
    });
  });

  test("100日ちょうどは扱い、101日は誤りにする", () => {
    const count = (to: string) => {
      const period = {
        from: "2027-01-01",
        to,
        skipWeekends: false,
        skipHolidays: false,
        ...TIMES,
      };
      const result = reflectPeriod([], period, [], day);
      return "error" in result ? result.error : result.days.length;
    };
    expect(count("2027-04-10")).toBe(100);
    expect(count("2027-04-11")).toBe("too-long");
    expect(count("9999-12-31")).toBe("too-long");
  });

  test("100日目の後が土日だけなら、誤りにしない", () => {
    // 平日が100日：2027-01-04（月）〜2027-05-21（金）。22・23日は土日
    const count = (to: string) => {
      const period = {
        from: "2027-01-04",
        to,
        skipWeekends: true,
        skipHolidays: false,
        ...TIMES,
      };
      const result = reflectPeriod([], period, [], day);
      return "error" in result ? result.error : result.days.length;
    };
    expect(count("2027-05-21")).toBe(100);
    expect(count("2027-05-23")).toBe(100);
    expect(count("2027-05-24")).toBe("too-long");
  });
});

describe("祝日を除く", () => {
  // 2027-03-19（金）〜23（火）：21日は春分の日（日曜）、22日は振替休日
  const holidayPeriod = (skipHolidays: boolean, skipWeekends = true) => ({
    from: "2027-03-19",
    to: "2027-03-23",
    skipWeekends,
    skipHolidays,
    ...TIMES,
  });
  const dates = (period: Period, existing: string[] = []) => {
    const result = reflectPeriod(
      existing.map((date) => day(date)),
      period,
      [],
      (date) => day(date, "新規"),
    );
    if ("error" in result) return result.error;
    return {
      days: result.days.map(({ date }) => date.slice(8)).join(" "),
      removed: result.removed.map(({ date }) => date.slice(8)).join(" "),
    };
  };

  test("振替休日を除き、土日を除かなければ祝日の日曜も除く", () => {
    expect(dates(holidayPeriod(true))).toEqual({ days: "19 23", removed: "" });
    expect(dates(holidayPeriod(true, false))).toEqual({
      days: "19 20 23",
      removed: "",
    });
    expect(dates(holidayPeriod(false))).toEqual({
      days: "19 22 23",
      removed: "",
    });
  });

  test("祝日を除くようにすると、祝日の実施日を取り除く", () => {
    expect(
      dates(holidayPeriod(true), ["2027-03-19", "2027-03-22", "2027-03-23"]),
    ).toEqual({ days: "19 23", removed: "22" });
  });

  test("国民の休日（2026-09-22）も除く", () => {
    const period = {
      ...holidayPeriod(true),
      from: "2026-09-21",
      to: "2026-09-24",
    };
    expect(dates(period)).toEqual({ days: "24", removed: "" });
  });

  test("実施日に祝日があれば、開き直したときに祝日を除かない", () => {
    const infer = (...dates: string[]) =>
      inferPeriod(
        dates.map((date) => ({ date, ...TIMES })),
        TIMES,
      );
    expect(infer("2027-03-19", "2027-03-23")).toEqual({
      period: {
        ...holidayPeriod(true),
        to: "2027-03-23",
      },
      // 祝日は「実施しない日」に含めない
      excludedDates: [],
    });
    expect(infer("2027-03-19", "2027-03-22").period.skipHolidays).toBe(false);
  });
});

describe("時間帯を実施日に使う", () => {
  const times = (startTime: string, endTime: string) => ({
    startTime,
    endTime,
  });

  test("開始・終了だけを変え、ほかの設定は保つ", () => {
    expect(
      applyTimes(
        [{ ...times("09:00", "12:00"), note: "除外あり" }],
        times("13:00", "16:00"),
      ),
    ).toEqual([{ ...times("13:00", "16:00"), note: "除外あり" }]);
  });

  test("開始・終了のどちらかが異なる日を返す", () => {
    const days = [
      times("13:00", "16:00"),
      times("13:00", "17:00"),
      times("09:00", "16:00"),
    ];
    expect(findDaysWithOtherTimes(days, times("13:00", "16:00"))).toEqual(
      days.slice(1),
    );
  });
});

describe("保存済みの実施日から、期間を求める", () => {
  const DEFAULT = { startTime: "14:00", endTime: "17:00" };
  const infer = (...dates: string[]) =>
    inferPeriod(
      dates.map((date) => ({ date: `2027-01-${date}`, ...DEFAULT })),
      DEFAULT,
    );

  test("実施日がなければ未入力で、時間帯は初めの値", () => {
    expect(infer()).toEqual({
      period: {
        from: "",
        to: "",
        skipWeekends: true,
        skipHolidays: true,
        ...DEFAULT,
      },
      excludedDates: [],
    });
  });

  test("間で抜けている平日を、実施しない日とする", () => {
    expect(infer("25", "18", "20", "21", "22")).toEqual({
      period: {
        from: "2027-01-18",
        to: "2027-01-25",
        skipWeekends: true,
        skipHolidays: true,
        ...DEFAULT,
      },
      excludedDates: ["2027-01-19"],
    });
  });

  test("土日の実施日があれば、土日も期間に含める", () => {
    expect(infer("22", "23", "25")).toEqual({
      period: {
        from: "2027-01-22",
        to: "2027-01-25",
        skipWeekends: false,
        skipHolidays: true,
        ...DEFAULT,
      },
      excludedDates: ["2027-01-24"],
    });
  });

  const inferTimes = (...days: [string, string, string][]) => {
    const { period } = inferPeriod(
      days.map(([date, startTime, endTime]) => ({
        date: `2027-01-${date}`,
        startTime,
        endTime,
      })),
      DEFAULT,
    );
    return `${period.startTime}〜${period.endTime}`;
  };

  test("時間帯は、最も多い組み合わせにする", () => {
    expect(
      inferTimes(
        ["18", "13:00", "16:00"],
        ["19", "09:00", "12:00"],
        ["20", "09:00", "12:00"],
      ),
    ).toBe("09:00〜12:00");
  });

  test("開始と終了は、別々ではなく組み合わせで数える", () => {
    expect(
      inferTimes(
        ["18", "09:00", "16:00"],
        ["19", "09:00", "12:00"],
        ["20", "13:00", "16:00"],
        ["21", "13:00", "16:00"],
      ),
    ).toBe("13:00〜16:00");
  });

  test("同数なら、入力の順に関係なく早い日の時間帯にする", () => {
    expect(inferTimes(["20", "13:00", "16:00"], ["19", "09:00", "12:00"])).toBe(
      "09:00〜12:00",
    );
  });
});
