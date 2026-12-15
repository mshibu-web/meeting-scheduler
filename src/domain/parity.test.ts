import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  canConfirmSchedule,
  getAbandonedAutoEndAt,
  getConfirmedAutoEndAt,
  getEndedAt,
  getPurgeAt,
  hasReached,
  isValidAnswerDeadline,
} from "./datetime/expiry";
import { fromJst } from "./datetime/jst";
import { generateWindows } from "./slots/generate";
import { findSlotSettingsErrors, hasEnoughWindows } from "./slots/settings";

/**
 * DB側のテスト（supabase/tests/parity.test.sql）に書かれた例を、アプリ側の関数にも通す。
 * 両方が同じ例に合格すれば、アプリ側とDB側の判定が一致している。
 */
type Cases = {
  autoEnd: {
    kind: "confirmed" | "abandoned" | "abandonedWithoutSlots" | "purge";
    at: string;
    expected: string;
  }[];
  ended: { manual: string | null; now: string; expected: string | null }[];
  confirmable: { lastMeeting: string; now: string; expected: boolean }[];
  reached: { limit: string; now: string; expected: boolean }[];
  deadline: { deadline: string; expected: boolean }[];
  settings: {
    meeting: number;
    buffer: number;
    /** 希望時間帯の単位。省略した例は60分（DB側も同じ） */
    window?: number;
    days: [string, string, string][];
    breaks: [string, string][];
    expected: boolean;
  }[];
  /** 必須回答数と希望時間帯の数（面談15分・準備5分、除外時間なし） */
  requiredChoices: {
    window: number;
    days: [string, string, string][];
    required: number;
    expected: boolean;
  }[];
};

const cases = readCases();

function readCases(): Cases {
  const sql = readFileSync(
    new URL("../../supabase/tests/parity.test.sql", import.meta.url),
    "utf8",
  );
  return JSON.parse(sql.split("$json$")[1]) as Cases;
}

function toDate(text: string | null): Date | null {
  return text === null ? null : new Date(text);
}

describe("アプリ側とDB側の判定の一致", () => {
  test.each(cases.autoEnd)(
    "自動終了・削除の期限：$kind $at",
    ({ kind, at, expected }) => {
      const instant = new Date(at);
      const actual = {
        confirmed: () => getConfirmedAutoEndAt(instant),
        abandoned: () => getAbandonedAutoEndAt(instant, new Date(0)),
        abandonedWithoutSlots: () => getAbandonedAutoEndAt(null, instant),
        purge: () => getPurgeAt(instant),
      }[kind]();
      expect(actual).toEqual(new Date(expected));
    },
  );

  test.each(cases.ended)(
    "終了した時点：手動 $manual、現在 $now",
    ({ manual, now, expected }) => {
      const autoEndAt = fromJst("2027-01-29");
      expect(getEndedAt(toDate(manual), autoEndAt, new Date(now))).toEqual(
        toDate(expected),
      );
    },
  );

  test.each(cases.confirmable)(
    "確定できる期限：$now",
    ({ lastMeeting, now, expected }) => {
      expect(canConfirmSchedule(new Date(lastMeeting), new Date(now))).toBe(
        expected,
      );
    },
  );

  test.each(cases.reached)("期限の判定：$now", ({ limit, now, expected }) => {
    expect(hasReached(new Date(limit), new Date(now))).toBe(expected);
  });

  test.each(cases.deadline)(
    "回答締切の設定：$deadline",
    ({ deadline, expected }) => {
      const firstSlotAt = fromJst("2099-01-18", "14:00");
      expect(isValidAnswerDeadline(new Date(deadline), firstSlotAt)).toBe(
        expected,
      );
    },
  );

  test.each(cases.settings)(
    "枠の設定：面談$meeting分・準備$buffer分・$days・除外$breaks",
    ({ meeting, buffer, window = 60, days, breaks, expected }) => {
      const errors = findSlotSettingsErrors({
        meetingMinutes: meeting,
        bufferMinutes: buffer,
        windowMinutes: window,
        days: days.map(([date, startTime, endTime]) => ({
          date,
          startTime,
          endTime,
          breaks: breaks.map(([startTime, endTime]) => ({
            startTime,
            endTime,
          })),
        })),
      });
      expect(errors.length === 0).toBe(expected);
    },
  );

  test.each(cases.requiredChoices)(
    "必須回答数：時間帯$window分・$days・必須$required件",
    ({ window, days, required, expected }) => {
      const windows = generateWindows({
        meetingMinutes: 15,
        bufferMinutes: 5,
        windowMinutes: window,
        days: days.map(([date, startTime, endTime]) => ({
          date,
          startTime,
          endTime,
          breaks: [],
        })),
      });
      expect(hasEnoughWindows(windows.length, required)).toBe(expected);
    },
  );
});
