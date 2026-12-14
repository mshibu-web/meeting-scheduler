const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const fullDateFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
});

const monthFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
});

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "long",
  day: "numeric",
  weekday: "short",
});

const timeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
});

/** 例：2027年1月12日(火) 17:00 */
export const formatDateTime = (instant: Date) => dateTimeFormat.format(instant);
/** 例：2027年1月18日(月) */
export const formatFullDate = (instant: Date) => fullDateFormat.format(instant);
/** 例：2027年1月 */
export const formatMonth = (instant: Date) => monthFormat.format(instant);
/** 例：1月18日(月) */
export const formatDate = (instant: Date) => dateFormat.format(instant);
/** 例：14:00 */
export const formatTime = (instant: Date) => timeFormat.format(instant);
/** 例：14:00〜14:15 */
export const formatTimeRange = (range: { startsAt: Date; endsAt: Date }) =>
  `${formatTime(range.startsAt)}〜${formatTime(range.endsAt)}`;
/** 例：1月18日(月) 14:00〜14:15 */
export const formatSlot = (range: { startsAt: Date; endsAt: Date }) =>
  `${formatDate(range.startsAt)} ${formatTimeRange(range)}`;
