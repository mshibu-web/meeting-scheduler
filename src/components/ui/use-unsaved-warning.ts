import { useEffect } from "react";

const DEFAULT_MESSAGE =
  "保存していない変更があります。移動すると、変更は失われます。移動しますか？";

/**
 * 保存していない変更があるまま、別の画面へ移動しようとしたら確認する。
 * 1つの画面で使うのは1か所だけにする（複数あると、確認が続けて出るため）。
 * - 管理画面の中のリンク：確認の画面を出す
 * - タブを閉じる・再読み込み・ログアウトなど：ブラウザが確認の画面を出す
 * ブラウザの「戻る」では確認しない（Next.jsが入力内容を保ち、「進む」で戻れるため）。
 */
export function useUnsavedWarning(
  hasUnsavedChanges: boolean,
  message: string = DEFAULT_MESSAGE,
) {
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    function handleClick(event: MouseEvent) {
      const opensNewTab =
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey;
      const link =
        event.target instanceof Element && event.target.closest("a[href]");
      if (!link || opensNewTab || window.confirm(message)) return;
      event.preventDefault();
      event.stopPropagation();
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    // リンク自体の処理より先に確認するため、capture で受け取る。
    document.addEventListener("click", handleClick, { capture: true });
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleClick, { capture: true });
    };
  }, [hasUnsavedChanges, message]);
}
