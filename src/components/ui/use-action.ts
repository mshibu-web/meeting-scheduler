import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

const UNEXPECTED_ERROR_MESSAGE =
  "処理を完了できませんでした。通信状況を確認して、もう一度お試しください。";

/**
 * 失敗の理由を利用者に伝える場合は、そのまま表示できる文を error で返す。
 * 成功したら何も返さない。
 */
type Action = () => Promise<{ error: string } | void | undefined>;

/**
 * Server Action を実行し、実行中かどうかと、失敗したときの文を返す。
 * 例外の場合は、詳細を表示せずに共通の文言にする。
 */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: Action, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result) {
          setError(result.error);
        } else {
          onSuccess?.();
        }
      } catch (caught) {
        // redirect() などの Next.js の内部処理は、失敗として扱わない。
        unstable_rethrow(caught);
        setError(UNEXPECTED_ERROR_MESSAGE);
      }
    });
  }

  return { pending, error, run, clearError: () => setError(null) };
}
