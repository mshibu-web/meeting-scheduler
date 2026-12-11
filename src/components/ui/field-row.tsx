import type { ReactNode } from "react";

/**
 * TextField を横に並べる。項目名・説明・入力欄・エラーの行を、隣の欄とそろえる。
 * 1つの欄の幅が16remを下回る場合は、縦に並べる。
 */
export function FieldRow({ children }: { children: ReactNode }) {
  // 縦に並んだときの間隔は、欄の下の余白で取る（行間で取ると、説明と入力欄の間も広がるため）。
  return (
    <div className="-mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-x-4 *:mb-4">
      {children}
    </div>
  );
}
