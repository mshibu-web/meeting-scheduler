"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SuccessMessage } from "@/components/ui/success-message";

const VISIBLE_MS = 4000;

type FlashMessageProps = {
  children?: ReactNode;
  /** 置く場所（既定は、一覧の見出しの下の余白に重ねる） */
  className?: string;
};

/** 移動の前の操作（保存・受付開始など）が完了したことを、数秒だけ表示する。 */
export function FlashMessage({
  children = "保存しました",
  className = "absolute top-full mt-2 px-3 py-1",
}: FlashMessageProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // 再読み込みや「戻る」で、もう一度表示されないようにする。
    window.history.replaceState(null, "", window.location.pathname);
    const timer = setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <SuccessMessage role="status" className={className}>
      {children}
    </SuccessMessage>
  );
}
