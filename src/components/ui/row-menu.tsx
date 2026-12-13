"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useHydrated } from "./use-hydrated";

export type RowMenuItem = {
  label: string;
  /** 読み上げ用の名前（一覧の各行で、対象を含めて区別する） */
  ariaLabel?: string;
  /** 削除など、取り消せない操作 */
  isDanger?: boolean;
  onSelect: () => void;
};

/**
 * 一覧の各行の「…」メニュー。押すと操作の一覧を開き、選ぶ・外を押す・Escキーで閉じる。
 * 操作の先で確認のダイアログを開く場合は、ダイアログをメニューの外に置く（メニューは閉じると消えるため）。
 */
export function RowMenu({
  label,
  items,
}: {
  /** 「…」ボタンの読み上げ用の名前 */
  label: string;
  items: RowMenuItem[];
}) {
  const id = useId();
  const hydrated = useHydrated();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    function closeOnOutside(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [isOpen]);

  function close() {
    setIsOpen(false);
    buttonRef.current?.focus();
  }

  if (items.length === 0) return null;

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={!hydrated}
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={`${id}-items`}
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex size-10 items-center justify-center rounded-lg border border-transparent text-xl font-bold text-foreground not-disabled:hover:bg-primary-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
      >
        <span aria-hidden="true">…</span>
      </button>
      {isOpen && (
        <ul
          id={`${id}-items`}
          className="absolute top-full right-0 z-10 mt-1 flex min-w-44 flex-col rounded-lg border border-border bg-surface py-1 shadow-lg"
        >
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                aria-label={item.ariaLabel}
                onClick={() => {
                  setIsOpen(false);
                  item.onSelect();
                }}
                className={`flex min-h-11 w-full items-center px-4 text-left whitespace-nowrap hover:bg-primary-soft focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-primary ${item.isDanger ? "font-bold text-danger" : "text-foreground"}`}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
