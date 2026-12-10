"use client";

import { Button } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";

/** 想定外のエラーの共通画面。エラーの詳細は個人情報を含みうるため表示しない。 */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <MessagePage title="エラーが発生しました">
      <p>時間をおいて、もう一度お試しください。</p>
      <Button onClick={() => retry()}>もう一度試す</Button>
    </MessagePage>
  );
}
