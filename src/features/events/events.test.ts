import { describe, expect, test, vi } from "vitest";
import { fromJst, toJstDateTime } from "@/domain/datetime/jst";
import { toUserMessage } from "@/lib/db-error";
import type { EventSettingsInput } from "./schema";
import {
  EVENT_STATUSES,
  canEnd,
  getCurrentStatus,
  getNextAction,
  type EventStatus,
} from "./status";
import { validateEventSettings } from "./validate-settings";

const NOW = fromJst("2027-01-04", "09:00");

function day(
  date: string,
  breaks: { startTime: string; endTime: string }[] = [],
) {
  return { date, startTime: "14:00", endTime: "15:00", breaks };
}

// requirements.md 3.4 の設定例をもとにした、架空の設定
const INPUT: EventSettingsInput = {
  title: "個人面談",
  className: "テスト組",
  plannedChildCount: "25",
  answerDeadline: "2027-01-12T17:00",
  meetingMinutes: "15",
  bufferMinutes: "5",
  windowMinutes: "60",
  maxChoices: "5",
  // 14:00〜15:00 の1日だけでは、60分単位の希望時間帯は1つになる。
  requiredChoices: "1",
  days: [day("2027-01-18")],
};

function validate(
  changes: Partial<Record<keyof EventSettingsInput, unknown>> = {},
) {
  return validateEventSettings({ ...INPUT, ...changes }, NOW);
}

function errorsOf(changes: Parameters<typeof validate>[0]) {
  const result = validate(changes);
  return "errors" in result ? result.errors : {};
}

function slotTimes(changes: Parameters<typeof validate>[0]) {
  const result = validate(changes);
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return result.windows.flatMap(({ slots }) =>
    slots.map(({ startsAt }) => toJstDateTime(startsAt).slice(11)),
  );
}

describe("面談設定の検証", () => {
  test("正しい入力から、締切の時点と面談枠を作る", () => {
    const result = validate();
    if ("errors" in result) throw new Error("誤りがないこと");
    expect(result.answerDeadline).toEqual(new Date("2027-01-12T08:00:00Z"));
    expect(result.settings).toMatchObject({
      meetingMinutes: 15,
      maxChoices: 5,
    });
    expect(slotTimes({})).toEqual(["14:00", "14:20", "14:40"]);
  });

  test("除外時間と、準備時間0分を反映する", () => {
    const breaks = [{ startTime: "14:15", endTime: "14:30" }];
    expect(
      slotTimes({ days: [day("2027-01-18", breaks)], bufferMinutes: "0" }),
    ).toEqual(["14:00", "14:30", "14:45"]);
  });

  test.each([
    ["面談名が空", { title: "  " }, "title", "入力してください"],
    ["面談名が101文字", { title: "あ".repeat(101) }, "title", "100文字以内"],
    [
      "クラス名が51文字",
      { className: "あ".repeat(51) },
      "className",
      "50文字以内",
    ],
    ["対象人数が空", { plannedChildCount: "" }, "plannedChildCount", "数字"],
    [
      "対象人数が0人",
      { plannedChildCount: "0" },
      "plannedChildCount",
      "1〜100",
    ],
    [
      "対象人数が101人",
      { plannedChildCount: "101" },
      "plannedChildCount",
      "1〜100",
    ],
    ["面談時間が文字", { meetingMinutes: "abc" }, "meetingMinutes", "数字"],
    ["面談時間が小数", { meetingMinutes: "7.5" }, "meetingMinutes", "数字"],
    ["面談時間が負", { meetingMinutes: "-5" }, "meetingMinutes", "数字"],
    ["面談時間が0分", { meetingMinutes: "0" }, "meetingMinutes", "5分以上"],
    ["面談時間が7分", { meetingMinutes: "7" }, "meetingMinutes", "5分単位"],
    ["準備時間が3分", { bufferMinutes: "3" }, "bufferMinutes", "5分単位"],
    ["最大回答数が0件", { maxChoices: "0" }, "maxChoices", "1〜5件"],
    ["最大回答数が6件", { maxChoices: "6" }, "maxChoices", "1〜5件"],
    [
      "必須が最大を超える",
      { maxChoices: "2", requiredChoices: "3" },
      "requiredChoices",
      "最大回答数以下",
    ],
    [
      "必須が希望時間帯の数を超える",
      { requiredChoices: "2" },
      "requiredChoices",
      "希望時間帯の数（1）以下",
    ],
    [
      "希望時間帯の単位が45分",
      { windowMinutes: "45" },
      "windowMinutes",
      "30分か60分",
    ],
    [
      "希望時間帯の単位が面談時間より短い",
      { windowMinutes: "30", meetingMinutes: "45" },
      "windowMinutes",
      "面談時間以上",
    ],
    ["希望時間帯の単位が空", { windowMinutes: "" }, "windowMinutes", "数字"],
    ["実施日がない", { days: [] }, "days", "反映してください"],
    [
      "実施日が多すぎる",
      { days: Array(101).fill(day("2027-01-18")) },
      "days",
      "100日以内",
    ],
    ["存在しない日付", { days: [day("2027-02-30")] }, "days.0.date", "日付"],
    [
      "日付の重複",
      { days: [day("2027-01-18"), day("2027-01-18")] },
      "days.1.date",
      "同じ日付",
    ],
    [
      "終了が開始より前",
      { days: [{ ...day("2027-01-18"), endTime: "13:00" }] },
      "days.0.endTime",
      "後に",
    ],
    [
      "時刻が未入力",
      { days: [{ ...day("2027-01-18"), endTime: "" }] },
      "days.0.endTime",
      "選んで",
    ],
    [
      "時刻が5分単位でない",
      { days: [{ ...day("2027-01-18"), startTime: "14:03" }] },
      "days.0.startTime",
      "5分単位",
    ],
    [
      "除外時間の順番が逆",
      { days: [day("2027-01-18", [{ startTime: "14:30", endTime: "14:30" }])] },
      "days.0.breaks.0.endTime",
      "後に",
    ],
    [
      "除外時間の終了だけ未入力（未入力の行の後でも、位置を間違えない）",
      {
        days: [
          day("2027-01-18", [
            { startTime: "", endTime: "" },
            { startTime: "14:10", endTime: "" },
          ]),
        ],
      },
      "days.0.breaks.1.endTime",
      "選んで",
    ],
    [
      "除外時間の開始だけ未入力",
      { days: [day("2027-01-18", [{ startTime: "", endTime: "14:30" }])] },
      "days.0.breaks.0.startTime",
      "選んで",
    ],
    [
      "枠が1つもできない",
      {
        days: [day("2027-01-18", [{ startTime: "14:10", endTime: "14:20" }])],
        meetingMinutes: "60",
        bufferMinutes: "0",
      },
      "days",
      "1つもできません",
    ],
    ["締切が空", { answerDeadline: "" }, "answerDeadline", "入力してください"],
    [
      "締切が存在しない日",
      { answerDeadline: "2027-02-30T10:00" },
      "answerDeadline",
      "正しい日時",
    ],
    [
      "締切が5分単位でない",
      { answerDeadline: "2027-01-12T17:03" },
      "answerDeadline",
      "5分単位",
    ],
    [
      "締切が現在ちょうど",
      { answerDeadline: "2027-01-04T09:00" },
      "answerDeadline",
      "現在より後",
    ],
    [
      "締切が最初の枠ちょうど",
      { answerDeadline: "2027-01-18T14:00" },
      "answerDeadline",
      "最初の面談枠より前",
    ],
  ])("%s", (_name, changes, path, message) => {
    const errors = errorsOf(changes);
    expect(Object.keys(errors)).toEqual([path]);
    expect(errors[path]).toContain(message);
  });

  test("両方とも未入力の除外時間は、誤りにせず、保存もしない", () => {
    const blank = { startTime: "", endTime: "" };
    const filled = { startTime: "14:10", endTime: "14:20" };
    const result = validate({
      days: [day("2027-01-18", [blank, filled, blank])],
    });
    if ("errors" in result) throw new Error(JSON.stringify(result.errors));
    expect(result.settings.days[0].breaks).toEqual([filled]);
    expect(
      result.windows.flatMap(({ slots }) =>
        slots.map(({ startsAt }) => toJstDateTime(startsAt)),
      ),
    ).toEqual(["2027-01-18T14:20", "2027-01-18T14:40"]);
  });

  test("境界の値を受け付ける", () => {
    expect(
      errorsOf({
        title: "😀".repeat(100),
        plannedChildCount: "1",
        maxChoices: "3",
        answerDeadline: "2027-01-18T13:55",
      }),
    ).toEqual({});
    // 枠は3つしかできないが、準備中は人数に足りなくても保存できる。
    expect(errorsOf({ plannedChildCount: "100" })).toEqual({});
  });

  test("締切は、最も早い実施日の枠と比べる", () => {
    expect(
      errorsOf({
        days: [day("2027-01-19"), day("2027-01-18")],
        answerDeadline: "2027-01-19T10:00",
      }),
    ).toHaveProperty("answerDeadline");
  });

  test("面談枠は300個まで", () => {
    const days = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        ...day(`2027-03-${String(i + 1).padStart(2, "0")}`),
        startTime: "09:00",
        endTime: "14:00",
      }));
    const settings = { meetingMinutes: "5", bufferMinutes: "0" };
    expect(errorsOf({ ...settings, days: days(5) })).toEqual({});
    expect(errorsOf({ ...settings, days: days(6) }).days).toContain("360個");
  });

  test.each([
    null,
    "abc",
    {},
    { ...INPUT, days: "abc" },
    { ...INPUT, title: 1 },
  ])("形式が違うデータを拒否する: %j", (input) => {
    expect(validateEventSettings(input, NOW)).toHaveProperty("errors");
  });
});

describe("案件の状態", () => {
  const event = {
    status: "collecting",
    endedAt: null,
    autoEndAt: fromJst("2027-02-21"),
  } as const;

  test("自動終了の時刻ちょうどから「面談終了」になる", () => {
    const limit = event.autoEndAt.getTime();
    expect(getCurrentStatus(event, new Date(limit - 1))).toBe("collecting");
    expect(getCurrentStatus(event, new Date(limit))).toBe("ended");
  });

  test("受付開始から確定までは終了・中止でき、準備中と終了後はできない", () => {
    expect(EVENT_STATUSES.filter(canEnd)).toEqual([
      "collecting",
      "adjusting",
      "confirmed",
    ]);
  });

  test("締切ちょうどから「次にやること」が変わる", () => {
    const deadline = fromJst("2027-01-12", "17:00");
    const before = new Date(deadline.getTime() - 1);
    const action = (status: EventStatus, now: Date) =>
      getNextAction(
        { id: "x", status, answerDeadline: deadline, childCount: 1 },
        now,
      );
    expect(action("collecting", before).message).toContain("状況");
    expect(action("collecting", deadline).message).toContain("調整");
    expect(action("preparing", before).link.label).toBe("回答受付を開始する");
    expect(action("preparing", deadline).link.label).toContain("締切");
  });

  test("準備中で園児が未登録なら、名簿の登録を案内する（締切後は締切の変更を優先）", () => {
    const action = (now: Date) =>
      getNextAction(
        { id: "x", status: "preparing", answerDeadline: NOW, childCount: 0 },
        now,
      );
    expect(action(new Date(NOW.getTime() - 1)).link.href).toBe(
      "/admin/x/responses",
    );
    expect(action(NOW).link.label).toContain("締切");
  });

  test("締切後は、準備中なら面談設定、それ以外（終了後を含む）なら日程調整の画面へ案内する", () => {
    // 締切ちょうど（締切後）の時点。
    const hrefs: Record<EventStatus, string> = {
      preparing: "/admin/x/settings",
      collecting: "/admin/x/schedule",
      adjusting: "/admin/x/schedule",
      confirmed: "/admin/x/schedule",
      ended: "/admin/x/schedule",
    };
    for (const status of EVENT_STATUSES) {
      const { link } = getNextAction(
        { id: "x", status, answerDeadline: NOW, childCount: 1 },
        NOW,
      );
      expect(link.href).toBe(hrefs[status]);
    }
  });
});

test("DBのエラーは、決まったコードだけを文言とログに使う", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(
    toUserMessage("test", { message: "not_found", code: "P0001" }),
  ).toContain("見つかりません");
  const personal = "Key (name)=(テスト園児01)";
  expect(
    toUserMessage("test", { message: personal, code: "23505" }),
  ).not.toContain("テスト園児");
  expect(log.mock.calls).toEqual([
    ["test:", "not_found"],
    ["test:", "23505"],
  ]);
  log.mockRestore();
});
