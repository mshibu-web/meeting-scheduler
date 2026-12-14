import type { DragEvent } from "react";

/**
 * 園児をドラッグして、日程の枠へ移す（PCのマウス操作だけ）。
 * ドロップした時点では変えず、ボタンの操作と同じ変更のダイアログを開く。
 * タッチ操作とキーボードでは、ブラウザの標準のドラッグ＆ドロップが使えないため、ボタンで操作する。
 */
export type DragHandlers = {
  onDragStart: (childId: string) => void;
  onDragEnd: () => void;
};

/** ドラッグできる要素に付ける属性。handlers がなければ（確定後など）ドラッグできない。 */
export function dragSourceProps(
  childId: string,
  handlers: DragHandlers | undefined,
) {
  if (!handlers) return {};
  return {
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = "move";
      // 一部のブラウザは、データがないとドラッグを始めない。中身は使わない。
      event.dataTransfer.setData("text/plain", "");
      handlers.onDragStart(childId);
    },
    onDragEnd: handlers.onDragEnd,
  };
}

/** つかめることを示す印（マウスで操作する端末だけに出す）。 */
export function DragHandle() {
  return (
    <span
      aria-hidden="true"
      title="ドラッグして、日程の枠へ移せます"
      className="hidden cursor-grab text-lg leading-none text-muted pointer-fine:inline"
    >
      ⠿
    </span>
  );
}
