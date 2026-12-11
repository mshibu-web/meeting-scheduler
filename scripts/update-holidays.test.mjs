// 実行: node --test scripts/
// 内閣府には接続しない。取得は、用意したCSVを返す偽物に置き換える。

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseHolidayCsv,
  renderModule,
  run,
  selectHolidays,
} from "./update-holidays.mjs";

const HEADER = "国民の祝日・休日月日,国民の祝日・休日名称";

/** year年の祝日を count 件、1月1日から1日ずつ並べた行 */
function rows(year, count) {
  return Array.from(
    { length: count },
    (_, i) => `${year}/1/${i + 1},祝日${i + 1}`,
  );
}

test("日付を0で埋めた形にし、名称を残す", () => {
  assert.deepEqual(
    parseHolidayCsv(
      `${HEADER}\r\n2026/5/6,休日\r\n2026/11/23,勤労感謝の日\r\n`,
    ),
    [
      { date: "2026-05-06", name: "休日" },
      { date: "2026-11-23", name: "勤労感謝の日" },
    ],
  );
});

test("形式や日付がおかしい行があれば中止する", () => {
  assert.throws(() => parseHolidayCsv(`${HEADER}\n2026-05-06,休日`), /2行目/);
  assert.throws(() => parseHolidayCsv(`${HEADER}\n2026/2/30,休日`), /日付/);
  assert.throws(() => parseHolidayCsv(`${HEADER}\n2026/2/3,`), /形式/);
  assert.throws(() => parseHolidayCsv(HEADER), /祝日の行がありません/);
});

test("指定した年以降だけを残し、範囲を返す", () => {
  const holidays = parseHolidayCsv(
    [HEADER, ...rows(2024, 16), ...rows(2025, 16), ...rows(2026, 16)].join(
      "\n",
    ),
  );
  const selected = selectHolidays(holidays, 2025);
  assert.equal(selected.firstYear, 2025);
  assert.equal(selected.lastYear, 2026);
  assert.equal(selected.holidays.length, 32);
  assert.equal(selected.holidays[0].date, "2025-01-01");
});

test("祝日が少なすぎる年や、重複があれば中止する", () => {
  const few = parseHolidayCsv(
    [HEADER, ...rows(2025, 16), ...rows(2026, 3)].join("\n"),
  );
  assert.throws(() => selectHolidays(few, 2025), /2026年の祝日が3件/);
  const duplicated = parseHolidayCsv(
    [HEADER, ...rows(2025, 16), "2025/1/1,元日"].join("\n"),
  );
  assert.throws(() => selectHolidays(duplicated, 2025), /重複/);
  assert.throws(
    () => selectHolidays(few, 2030),
    /2030年以降の祝日がありません/,
  );
});

test("出典と範囲を書いたデータファイルを作る", () => {
  const text = renderModule(
    {
      holidays: [{ date: "2026-05-06", name: "休日" }],
      firstYear: 2026,
      lastYear: 2026,
    },
    "2026-12-12",
  );
  assert.match(text, /出典：内閣府「国民の祝日について」/);
  assert.match(text, /2026-12-12取得/);
  assert.match(text, /HOLIDAY_YEARS = \{ first: 2026, last: 2026 \}/);
  assert.match(text, / {2}"2026-05-06": "休日",/);
});

test("Shift_JISのCSVを読み、取得した年の前年から書き出す", async () => {
  const csv = [HEADER, ...rows(2025, 16), ...rows(2026, 16), ...rows(2027, 16)]
    .join("\r\n")
    .replace(",祝日1\r", ",元日\r");
  const written = [];
  await run({
    fetchCsv: async () => encodeShiftJis(csv),
    write: (text) => written.push(text),
    today: "2026-12-12",
    log: () => {},
  });
  assert.equal(written.length, 1);
  assert.match(written[0], /first: 2025, last: 2027/);
  assert.match(written[0], /"2025-01-01": "元日"/);
});

test("Shift_JISとして読めないデータでは、書き出さずに中止する", async () => {
  const written = [];
  await assert.rejects(
    run({
      fetchCsv: async () => new Uint8Array([0x82, 0x0a]),
      write: (text) => written.push(text),
      today: "2026-12-12",
      log: () => {},
    }),
  );
  assert.equal(written.length, 0);
});

/** テスト用：Shift_JISに変換する（TextEncoderはUTF-8しか作れないため、対応表を作る）。 */
function encodeShiftJis(text) {
  const decoder = new TextDecoder("shift_jis");
  const table = new Map();
  for (let lead = 0x81; lead <= 0xfc; lead += 1) {
    for (let trail = 0x40; trail <= 0xfc; trail += 1) {
      const char = decoder.decode(new Uint8Array([lead, trail]));
      if (char.length === 1 && !table.has(char)) table.set(char, [lead, trail]);
    }
  }
  const bytes = [];
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code < 0x80) bytes.push(code);
    else bytes.push(...table.get(char));
  }
  return new Uint8Array(bytes);
}
