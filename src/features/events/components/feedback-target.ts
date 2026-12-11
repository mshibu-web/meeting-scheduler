/** 面談設定で、操作の結果を表示する場所。日ごとのカードは、実施日の位置で表す。 */
export type FeedbackTarget = "minutes" | "period" | `day-${number}`;
