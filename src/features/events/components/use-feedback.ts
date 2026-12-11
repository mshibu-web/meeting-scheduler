import { useEffect, useRef, useState } from "react";

const VISIBLE_MS = 4000;
/** 文字の入力中に何度も表示しないよう、打ち終わるのを待つ時間 */
const TYPING_DELAY_MS = 500;

/** メッセージを表示する場所。日ごとのカードは、実施日の位置で表す。 */
export type FeedbackTarget = "minutes" | "period" | `day-${number}`;

type Feedback = { target: FeedbackTarget; message: string };

export type FeedbackState = ReturnType<typeof useFeedback>;

/** 操作の結果を、変更した場所の近くに数秒だけ表示する。表示するのは常に1つ。 */
export function useFeedback() {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  function clearTimers() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setFeedback(null);
    },
    [],
  );

  /** message が null なら、表示中のメッセージを消す。 */
  function showFeedback(
    target: FeedbackTarget,
    message: string | null,
    { isTyping = false } = {},
  ) {
    clearTimers();
    if (!message) {
      setFeedback(null);
      return;
    }
    const show = () => {
      setFeedback({ target, message });
      timers.current.push(setTimeout(() => setFeedback(null), VISIBLE_MS));
    };
    if (isTyping) {
      setFeedback(null);
      timers.current.push(setTimeout(show, TYPING_DELAY_MS));
    } else {
      show();
    }
  }

  return {
    showFeedback,
    feedbackMessage: feedback?.message ?? "",
    feedbackOf: (target: FeedbackTarget) =>
      feedback?.target === target ? feedback.message : null,
  };
}
