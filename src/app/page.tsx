import { ButtonLink } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";

export default function Home() {
  return (
    <MessagePage title="Meeting Scheduler">
      <p>面談の日程を、公平に自動で調整するシステムです。</p>
      <ButtonLink href="/login">管理者ログイン</ButtonLink>
    </MessagePage>
  );
}
