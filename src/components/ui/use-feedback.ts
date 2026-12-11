import { useEffect, useRef, useState } from "react";

const VISIBLE_MS = 4000;
/** 文字の入力中に何度も表示しないよう、打ち終わるのを待つ時間 */
const TYPING_DELAY_MS = 500;

type Feedback<Target> = { target: Target; message: string };

export type FeedbackState<Target extends string> = ReturnType<
  typeof useFeedback<Target>
>;

/**
 * 操作の結果を、変更した場所の近くに数秒だけ表示する。表示するのは常に1つ。
 * Target は、メッセージを表示する場所の名前。
 */
export function useFeedback<Target extends string>() {
  const [feedback, setFeedback] = useState<Feedback<Target> | null>(null);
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
    target: Target,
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
    feedbackOf: (target: Target) =>
      feedback?.target === target ? feedback.message : null,
  };
}
