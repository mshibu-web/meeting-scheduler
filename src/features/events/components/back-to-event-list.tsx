import Link from "next/link";

/**
 * 管理者の各画面の左上に置く、面談案件一覧へ戻るリンク。印刷には出さない。
 * 未保存の変更があるときの確認は useUnsavedWarning がリンクのクリックで行うため、
 * ボタンや router.push にはせず、リンクのままにする。
 */
export function BackToEventList() {
  return (
    <Link
      href="/admin"
      className="inline-flex min-h-11 items-center gap-1 self-start font-bold text-primary underline focus-visible:outline-3 focus-visible:outline-primary print:hidden"
    >
      <span aria-hidden="true">←</span>
      面談案件一覧に戻る
    </Link>
  );
}
