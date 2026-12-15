"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { formatDateTime } from "@/lib/format";
import { submitResponse } from "../actions";
import type { Survey } from "../queries";
import { ChoiceList } from "./choice-list";
import { WindowPicker } from "./window-picker";

/** 画面の段階：回答の表示 → 選ぶ → 確認 → 完了。 */
type Step = "answered" | "select" | "confirm" | "done";

/** 回答受付中（締切前）の保護者の画面：希望時間帯を選び、確認して送る。締切前は何度でも変更できる。 */
export function SurveyAnswer({ survey }: { survey: Survey }) {
  const hydrated = useHydrated();
  const [step, setStep] = useState<Step>(
    survey.hasAnswered ? "answered" : "select",
  );
  // 変更するときは、今の回答から選び直す。
  const [selected, setSelected] = useState(() =>
    survey.choices.map((choice) => choice.id),
  );
  const submit = useAction();
  const windowById = new Map(
    survey.windows.map((window) => [window.id, window]),
  );
  const selectedWindows = selected.flatMap((id) => windowById.get(id) ?? []);
  const deadline = (
    <p>
      回答期限：
      <span className="font-bold">{formatDateTime(survey.answerDeadline)}</span>
    </p>
  );

  if (step === "answered" || step === "done") {
    return (
      <>
        {step === "done" ? (
          <SuccessMessage
            role="status"
            className="self-start px-3 py-1 text-lg"
          >
            回答を受け付けました
          </SuccessMessage>
        ) : (
          <h2 className="text-xl font-bold">
            <span aria-hidden="true">✓ </span>回答済みです
          </h2>
        )}
        <ChoiceList
          choices={step === "done" ? selectedWindows : survey.choices}
        />
        {deadline}
        <p className="text-sm text-muted">
          回答期限までは、このURLから何度でも変更できます。
        </p>
        <div>
          <Button variant="secondary" onClick={() => setStep("select")}>
            回答を変更する
          </Button>
        </div>
      </>
    );
  }

  if (step === "confirm") {
    return (
      <>
        <h2 className="text-xl font-bold">この内容で送信しますか？</h2>
        <ChoiceList choices={selectedWindows} />
        <div role="alert" className="empty:hidden">
          {submit.error && <FieldError message={submit.error} />}
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            variant="secondary"
            disabled={submit.pending}
            onClick={() => {
              submit.clearError();
              setStep("select");
            }}
          >
            修正する
          </Button>
          <Button
            // 読み込み前の送信は拒否されるため、読み込みが終わるまで押せなくする（docs/design.md 10章）。
            // 送信中も押せなくし、二重送信を防ぐ（DBでも、回答をまるごと置き換える）。
            disabled={!hydrated || submit.pending}
            onClick={() =>
              submit.run(
                () => submitResponse(survey.linkId, selected),
                () => setStep("done"),
              )
            }
          >
            {submit.pending ? "送信中…" : "送信する"}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <h2 className="text-xl font-bold">希望する時間帯をお選びください</h2>
      {deadline}
      <WindowPicker
        windows={survey.windows}
        meetingMinutes={survey.meetingMinutes}
        selected={selected}
        maxChoices={survey.maxChoices}
        requiredChoices={survey.requiredChoices}
        onChange={setSelected}
        onNext={() => setStep("confirm")}
      />
    </>
  );
}
