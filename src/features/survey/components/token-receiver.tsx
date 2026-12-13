"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";
import { surveyPath } from "../survey-cookie";
import { UNAVAILABLE_DETAIL, UNAVAILABLE_TITLE } from "../messages";

type ReceiveState = "checking" | "unavailable" | "failed";

/**
 * 個別URL（/s#トークン）を受け取る（docs/design.md 6章）。
 * # の後ろはサーバーに送られないため、ここで取り出してすぐアドレス欄から消し、
 * 本文で照合に送る。照合できたら、その園児の画面へ移動する（Cookie はサーバーが発行する）。
 */
export function TokenReceiver() {
  const [state, setState] = useState<ReceiveState>("checking");
  // トークンはメモリにだけ持つ（再試行のため）。保存領域やURLには残さない。
  const tokenRef = useRef<string | null>(null);

  async function exchange() {
    setState("checking");
    try {
      const response = await fetch("/api/survey/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenRef.current }),
        cache: "no-store",
      });
      if (response.status >= 500) {
        setState("failed");
        return;
      }
      const result = (await response.json()) as
        { ok: true; linkId: string } | { ok: false };
      if (!result.ok) {
        setState("unavailable");
        return;
      }
      tokenRef.current = null;
      // 戻るボタンでこの画面に戻らないよう、履歴を置き換えて移動する。
      window.location.replace(surveyPath(result.linkId));
    } catch {
      // 通信できなかった（電波が弱いなど）。トークンは手元にあるため、もう一度試せる。
      setState("failed");
    }
  }

  useEffect(() => {
    /** アドレス欄の # の後ろを取り出して消し、照合する。 */
    function receive() {
      const hash = window.location.hash.slice(1);
      // 画面の共有・スクリーンショット・履歴にトークンが残らないよう、すぐに消す。
      if (hash) window.history.replaceState(null, "", window.location.pathname);
      // 開発時の二重実行では、消した後に呼ばれるため、取り出し済みのトークンを使う。
      if (hash || tokenRef.current === null) tokenRef.current = hash;
      if (tokenRef.current === "") {
        setState("unavailable");
        return;
      }
      void exchange();
    }
    receive();
    // この画面を開いたまま、別の個別URL（兄弟姉妹の分など）を開いた場合
    window.addEventListener("hashchange", receive);
    return () => window.removeEventListener("hashchange", receive);
  }, []);

  if (state === "unavailable") {
    return (
      <MessagePage title={UNAVAILABLE_TITLE}>
        <p>{UNAVAILABLE_DETAIL}</p>
      </MessagePage>
    );
  }
  if (state === "failed") {
    return (
      <MessagePage title="通信できませんでした">
        <p>電波の良い場所で、もう一度お試しください。</p>
        <Button onClick={() => void exchange()}>もう一度試す</Button>
      </MessagePage>
    );
  }
  return (
    <MessagePage title="確認しています…">
      <p role="status">しばらくお待ちください。</p>
    </MessagePage>
  );
}
