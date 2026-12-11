// カレンダーの表示に使う日付の計算。日付は "2027-01-18"、月は "2027-01" の形で扱う。

/** その月の日付を、日曜始まりの週ごとに返す。前後の月にあたる部分は null。 */
export function listWeeks(month: string): (string | null)[][] {
  const first = parse(`${month}-01`);
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let day = 1; day <= countDays(month); day += 1) {
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) =>
    cells.slice(week * 7, week * 7 + 7),
  );
}

export function addDays(date: string, days: number): string {
  const moved = parse(date);
  moved.setUTCDate(moved.getUTCDate() + days);
  return format(moved) ?? date;
}

/** 月を移動する。移動先にない日（31日など）は、その月の末日にする。 */
export function addMonths(date: string, months: number): string {
  const moved = parse(`${date.slice(0, 7)}-01`);
  moved.setUTCMonth(moved.getUTCMonth() + months);
  const month = format(moved)?.slice(0, 7);
  if (!month) return date;
  const day = Math.min(Number(date.slice(8)), countDays(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

function countDays(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

function parse(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** 西暦1〜9999年の外になる場合は null を返す。 */
function format(instant: Date): string | null {
  const date = instant.toISOString().slice(0, 10);
  return /^\d{4}-/.test(date) && date >= "0001" ? date : null;
}
