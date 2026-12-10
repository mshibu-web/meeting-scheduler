"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * 画面をリンクで開き直したら、中の入力内容を初期状態に戻す。
 * Next.jsは移動前の画面を保持するため、これがないと古い内容が残る。
 * ブラウザの「戻る」では、入力内容を保つ。
 */
export function ResetOnNavigation({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
