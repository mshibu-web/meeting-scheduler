import type { ReactNode } from "react";
import { SuccessMessage } from "./success-message";

type StatusLineProps = {
  /** 一時的に表示するメッセージ（なければ children を表示する） */
  message?: string | null;
  children: ReactNode;
};

/**
 * 普段は説明文を表示し、操作の後だけメッセージに切り替える1行。
 * 説明文の場所を空けたまま重ね、幅が狭いときは折り返す分も空けておくため、切り替えても周りの位置は動かない。
 * 読み上げは、画面ごとに1か所の role="status" で行う。
 */
export function StatusLine({ message, children }: StatusLineProps) {
  return (
    <div className="grid min-h-6 items-start text-sm max-sm:min-h-12 max-[20rem]:min-h-18">
      <p
        className={`col-start-1 row-start-1 text-muted ${message ? "invisible" : ""}`}
      >
        {children}
      </p>
      {message && (
        <SuccessMessage
          data-testid="feedback"
          className="col-start-1 row-start-1 justify-self-start px-2"
        >
          {message}
        </SuccessMessage>
      )}
    </div>
  );
}
