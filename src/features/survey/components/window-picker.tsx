"use client";

import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/ui/use-hydrated";
import { groupByJstDate } from "@/domain/datetime/jst";
import { formatDate, formatTimeRange } from "@/lib/format";
import {
  countRemainingRequired,
  countSelectableChoices,
  toggleChoice,
} from "../choices";
import type { SurveyWindow } from "../queries";

type WindowPickerProps = {
  windows: SurveyWindow[];
  /** 1人あたりの面談時間（分） */
  meetingMinutes: number;
  /** 選んだ時間帯のID（第1希望から順） */
  selected: string[];
  maxChoices: number;
  requiredChoices: number;
  onChange: (selected: string[]) => void;
  onNext: () => void;
};

/**
 * 希望時間帯を選ぶ（スマホで押しやすいよう、日付ごとに時間帯のボタンを並べる）。
 * 押した順に第1希望・第2希望…とし、もう一度押すと外して繰り上げる。
 */
export function WindowPicker({
  windows,
  meetingMinutes,
  selected,
  maxChoices,
  requiredChoices,
  onChange,
  onNext,
}: WindowPickerProps) {
  // 時間帯が最大の希望数より少ない案件では、時間帯の数までしか選べない。
  const limit = countSelectableChoices(maxChoices, windows.length);
  const remaining = countRemainingRequired(selected.length, requiredChoices);
  // 読み込み前に押しても選べないため、読み込みが終わるまで押せなくする（ほかのボタンと同じ）。
  const hydrated = useHydrated();
  const isFull = selected.length >= limit;

  return (
    <>
      <p>
        面談を希望する時間帯を、
        <span className="font-bold">希望の高い順に</span>
        押してください。もう一度押すと外せます。
      </p>
      <p className="text-sm">
        面談（{meetingMinutes}
        分）は、選んだ時間帯の中で行います。開始時刻は、日程が決まったときにお知らせします。
      </p>
      <p className="flex flex-wrap gap-2 text-sm font-bold">
        <span className="rounded-full bg-primary-soft px-3 py-1">
          必須 {requiredChoices}件
        </span>
        <span className="rounded-full bg-primary-soft px-3 py-1">
          最大 {limit}件
        </span>
      </p>
      {groupByJstDate(windows).map(({ date, slots: dayWindows }) => (
        <section key={date} aria-label={formatDate(dayWindows[0]!.startsAt)}>
          <h3 className="mb-2 font-bold">
            {formatDate(dayWindows[0]!.startsAt)}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {dayWindows.map((window) => {
              const rank = selected.indexOf(window.id) + 1;
              return (
                <WindowButton
                  key={window.id}
                  window={window}
                  rank={rank}
                  disabled={!hydrated || (rank === 0 && isFull)}
                  onClick={() =>
                    onChange(toggleChoice(selected, window.id, limit))
                  }
                />
              );
            })}
          </div>
        </section>
      ))}
      {/* 画面の下に固定し、選んだ数と、次へ進めるかを常に示す。
          左右・下の負の余白と角丸は、外側のカードの余白（p-6）・角丸に合わせている。 */}
      <div className="sticky bottom-0 -mx-6 -mb-6 flex items-center gap-3 rounded-b-2xl border-t border-divider bg-surface px-6 py-3">
        <p className="min-w-0 flex-1 text-sm" role="status">
          <span className="font-bold">
            選択中 {selected.length}／{limit}件
          </span>
          <br />
          {remaining > 0
            ? `あと${remaining}件選んでください（必須）`
            : isFull
              ? "最大まで選びました"
              : `あと${limit - selected.length}件選べます（任意）`}
        </p>
        <div className="w-32 shrink-0">
          <Button disabled={remaining > 0} onClick={onNext}>
            確認へ
          </Button>
        </div>
      </div>
    </>
  );
}

function WindowButton({
  window,
  rank,
  disabled,
  onClick,
}: {
  window: SurveyWindow;
  /** 第何希望か（選んでいなければ 0） */
  rank: number;
  disabled: boolean;
  onClick: () => void;
}) {
  const time = formatTimeRange(window);
  const isSelected = rank > 0;
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      aria-label={`${formatDate(window.startsAt)} ${time}${isSelected ? ` 第${rank}希望` : ""}`}
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-14 flex-col items-center justify-center rounded-lg border-2 px-2 py-1 font-bold tabular-nums focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        isSelected
          ? "border-primary bg-primary text-surface"
          : "border-border bg-surface text-foreground disabled:border-divider disabled:text-muted"
      }`}
    >
      <span>{time}</span>
      {isSelected && <span className="text-sm">第{rank}希望</span>}
    </button>
  );
}
