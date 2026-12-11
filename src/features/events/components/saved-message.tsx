"use client";

import { useEffect, useState } from "react";
import { SuccessMessage } from "@/components/ui/success-message";

const VISIBLE_MS = 4000;

/** 保存が完了したことを、一覧の上に数秒だけ表示する。 */
export function SavedMessage() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // 再読み込みや「戻る」で、もう一度表示されないようにする。
    window.history.replaceState(null, "", window.location.pathname);
    const timer = setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <SuccessMessage role="status" className="absolute top-full mt-2 px-3 py-1">
      保存しました
    </SuccessMessage>
  );
}
