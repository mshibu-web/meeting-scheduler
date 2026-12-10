import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";

export const metadata: Metadata = { title: "ページが見つかりません" };

export default function NotFound() {
  return (
    <MessagePage title="ページが見つかりません">
      <p>URLが間違っているか、ページがなくなった可能性があります。</p>
      <ButtonLink href="/" variant="secondary">
        トップへ戻る
      </ButtonLink>
    </MessagePage>
  );
}
