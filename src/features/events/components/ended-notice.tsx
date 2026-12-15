import { formatFullDate } from "@/lib/format";

/** 終了した案件の案内（個別URLの無効化と、個人情報の削除予定日）。 */
export function EndedNotice({ purgeAt }: { purgeAt: Date }) {
  return (
    <div
      data-testid="ended-notice"
      className="rounded-lg border border-border bg-surface p-4"
    >
      <p className="font-bold">この案件は終了しています。</p>
      <p>
        個別URLは使えません。個人情報は{" "}
        <strong>{formatFullDate(purgeAt)}</strong>{" "}
        に自動で削除され、その後は見られなくなります。必要な内容は、それまでに確認してください。
      </p>
    </div>
  );
}
