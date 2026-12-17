"use client";

import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { useAction } from "@/components/ui/use-action";
import { renameChild } from "../actions";
import { isValidNameLength, MAX_NAME_LENGTH, normalizeLine } from "../names";
import type { RosterChild } from "../queries";

type ChildNameEditorProps = {
  child: RosterChild;
  number: number;
  onCancel: () => void;
  onSaved: () => void;
  /** 保存していない変更があるかを知らせる（同じ関数を渡し続けること） */
  onDirtyChange: (childId: string, isDirty: boolean) => void;
};

/** 園児の名前の誤字を修正する欄。Esc キーで取り消す。 */
export function ChildNameEditor({
  child,
  number,
  onCancel,
  onSaved,
  onDirtyChange,
}: ChildNameEditorProps) {
  const id = useId();
  const [name, setName] = useState(child.name);
  const [inputError, setInputError] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const message = inputError ?? error;
  const isDirty = normalizeLine(name) !== child.name;

  useEffect(() => {
    onDirtyChange(child.id, isDirty);
    // 保存・取り消しのほか、名簿の絞り込みで行ごと消えたときも、変更なしに戻す。
    return () => onDirtyChange(child.id, false);
  }, [child.id, isDirty, onDirtyChange]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizeLine(name);
    if (!isValidNameLength(normalized)) {
      setInputError(`名前は1〜${MAX_NAME_LENGTH}文字で入力してください。`);
      return;
    }
    setInputError(null);
    if (normalized === child.name) {
      onCancel();
      return;
    }
    run(() => renameChild(child.id, normalized), onSaved);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && !pending) onCancel();
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="w-8 shrink-0 text-right text-muted">{number}</span>
        <label htmlFor={id} className="sr-only">
          「{child.name}」の新しい名前
        </label>
        <input
          id={id}
          value={name}
          // 修正を始めたら、すぐに入力できるようにする。
          autoFocus
          onChange={(event) => setName(event.target.value)}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          className="min-h-12 min-w-0 flex-1 basis-40 rounded-lg border border-border bg-surface px-3 focus-visible:outline-3 focus-visible:outline-primary aria-invalid:border-2 aria-invalid:border-danger"
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "保存中…" : "保存"}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={onCancel}>
            キャンセル
          </Button>
        </div>
      </div>
      <div role="alert" className="empty:hidden">
        {message && <FieldError id={`${id}-error`} message={message} />}
      </div>
    </form>
  );
}
