"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/ui/use-hydrated";
import { GUIDE_PLACEHOLDERS } from "../guide-text";

/**
 * 差し込み項目を入れるボタン。普段は1つのボタンだけにし、押したときだけ項目を並べる。
 * 項目を選ぶと、呼び出し側がカーソルの位置に入れ、並びは閉じる。
 */
export function PlaceholderMenu({
  onSelect,
}: {
  onSelect: (placeholder: string) => void;
}) {
  const id = useId();
  const hydrated = useHydrated();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        disabled={!hydrated}
        aria-expanded={isOpen}
        aria-controls={`${id}-items`}
        onClick={() => setIsOpen(!isOpen)}
      >
        差し込み項目を入れる {isOpen ? "▲" : "▼"}
      </Button>
      {isOpen && (
        <div
          id={`${id}-items`}
          role="group"
          aria-label="差し込み項目"
          className="flex flex-wrap gap-2"
        >
          {GUIDE_PLACEHOLDERS.map((placeholder) => (
            <Button
              key={placeholder}
              variant="secondary"
              aria-label={`{${placeholder}}を入れる`}
              onClick={() => {
                onSelect(placeholder);
                setIsOpen(false);
              }}
            >
              {placeholder}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
