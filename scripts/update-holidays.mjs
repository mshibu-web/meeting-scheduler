// 内閣府の祝日データ（CSV）を取得し、src/domain/datetime/holidays.data.ts を作り直す。
// 実行: npm run holidays:update（毎年2月以降に、翌年分が掲載されてから行う）
//
// - アプリの実行中には外部へ接続しない。このスクリプトを実行したときだけ取得する。
// - 形式がおかしいときは、ファイルを書き換えずに中止する。
// - 保存するのは、取得した年の前年から、データの最新年まで。

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const SOURCE_URL =
  "https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv";
const OUTPUT = join(
  import.meta.dirname,
  "..",
  "src",
  "domain",
  "datetime",
  "holidays.data.ts",
);
/** 1年あたりの祝日・休日は、少なくともこの数ある（欠けたデータを見逃さないため）。 */
const MIN_HOLIDAYS_PER_YEAR = 15;

/** CSVの本文を、日付（"2027-01-01"）と名称の一覧にする。1行目は見出し。 */
export function parseHolidayCsv(text) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) throw new Error("中止: CSVに祝日の行がありません。");
  return lines.slice(1).map((line, index) => {
    const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2}),(.+)$/.exec(line.trim());
    if (!match) {
      throw new Error(`中止: CSVの${index + 2}行目の形式が想定と違います。`);
    }
    const [, year, month, day, name] = match;
    const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    if (!isValidDate(date)) {
      throw new Error(`中止: CSVの${index + 2}行目の日付が正しくありません。`);
    }
    return { date, name: name.trim() };
  });
}

/** firstYear 以降の祝日だけを残し、年ごとの数を確かめる。 */
export function selectHolidays(holidays, firstYear) {
  const selected = holidays
    .filter(({ date }) => Number(date.slice(0, 4)) >= firstYear)
    .toSorted((a, b) => a.date.localeCompare(b.date));
  if (selected.length === 0) {
    throw new Error(`中止: ${firstYear}年以降の祝日がありません。`);
  }
  const lastYear = Number(selected.at(-1).date.slice(0, 4));
  for (let year = firstYear; year <= lastYear; year += 1) {
    const count = selected.filter(({ date }) =>
      date.startsWith(`${year}-`),
    ).length;
    if (count < MIN_HOLIDAYS_PER_YEAR) {
      throw new Error(`中止: ${year}年の祝日が${count}件しかありません。`);
    }
  }
  const dates = selected.map(({ date }) => date);
  if (new Set(dates).size !== dates.length) {
    throw new Error("中止: 同じ日付の祝日が重複しています。");
  }
  return { holidays: selected, firstYear, lastYear };
}

/** データファイルの本文を作る。Prettier の整形結果と同じ形にする。 */
export function renderModule({ holidays, firstYear, lastYear }, fetchedOn) {
  const entries = holidays
    .map(({ date, name }) => `  "${date}": ${JSON.stringify(name)},`)
    .join("\n");
  return `// 自動生成（scripts/update-holidays.mjs）。手で編集せず、npm run holidays:update で更新する。
// 出典：内閣府「国民の祝日について」${SOURCE_URL}（${fetchedOn}取得）
// 公共データ利用規約（第1.0版）に基づき、年の範囲を絞り、日付の形を変えて作成。
// 振替休日と国民の休日は、名称が「休日」になっている。

/** 祝日データがある年の範囲 */
export const HOLIDAY_YEARS = { first: ${firstYear}, last: ${lastYear} } as const;

/** 日付（"2027-01-01"）と、祝日の名称 */
export const HOLIDAYS: Readonly<Record<string, string>> = {
${entries}
};
`;
}

export async function run({
  fetchCsv = fetchFromSource,
  write = (text) => writeFileSync(OUTPUT, text),
  today = toJstDate(new Date()),
  log = console.log,
} = {}) {
  const bytes = await fetchCsv();
  const text = new TextDecoder("shift_jis", { fatal: true }).decode(bytes);
  const firstYear = Number(today.slice(0, 4)) - 1;
  const selected = selectHolidays(parseHolidayCsv(text), firstYear);
  write(renderModule(selected, today));
  log(
    `祝日データを更新しました：${selected.firstYear}〜${selected.lastYear}年（${selected.holidays.length}件）`,
  );
}

async function fetchFromSource() {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error(`中止: 祝日データを取得できません（${response.status}）。`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

function isValidDate(date) {
  const parsed = new Date(`${date}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date)
  );
}

/** 日本時間の日付。実行する環境の時刻設定に頼らない。 */
function toJstDate(instant) {
  return new Date(instant.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  run().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
