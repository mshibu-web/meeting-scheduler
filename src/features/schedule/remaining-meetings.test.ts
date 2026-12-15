import { expect, test } from "vitest";
import type { ScheduleChild, ScheduleSlot } from "./board";
import { countRemainingMeetings } from "./remaining-meetings";

const at = (time: string) => new Date(`2027-01-18T${time}:00+09:00`);
const slots: ScheduleSlot[] = [
  { id: "s1", windowId: "w", startsAt: at("14:00"), endsAt: at("14:15") },
  { id: "s2", windowId: "w", startsAt: at("14:20"), endsAt: at("14:35") },
  { id: "empty", windowId: "w", startsAt: at("14:40"), endsAt: at("14:55") },
];
const child = (id: string, slotId: string | null): ScheduleChild => ({
  id,
  name: id,
  hasResponded: true,
  choices: [],
  assignment: slotId ? { slotId, source: "auto", choiceRank: 1 } : null,
});
const children = [child("a", "s1"), child("b", "s2"), child("c", null)];

test("終了時刻を過ぎていない割り当てだけを数える（空き枠・未割り当ては数えない）", () => {
  const count = (time: string) =>
    countRemainingMeetings(children, slots, at(time));
  expect(count("13:00")).toBe(2);
  // 面談の途中は、まだ終わっていない。終了時刻ちょうどで終わったとみなす。
  expect(count("14:10")).toBe(2);
  expect(count("14:15")).toBe(1);
  expect(count("14:35")).toBe(0);
});
