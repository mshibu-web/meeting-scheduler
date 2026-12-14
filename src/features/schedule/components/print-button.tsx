"use client";

import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/ui/use-hydrated";

/** ブラウザの印刷を開く。 */
export function PrintButton() {
  const hydrated = useHydrated();
  return (
    <Button disabled={!hydrated} onClick={() => window.print()}>
      印刷する
    </Button>
  );
}
