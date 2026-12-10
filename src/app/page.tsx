import { ButtonLink } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";

export default function Home() {
  return (
    <MessagePage title="Meeting Scheduler">
      <p>面談の日程を、公平に自動で調整するシステムです。</p>
      <ButtonLink href="/login">管理者ログイン</ButtonLink>
      <p className="text-sm text-muted">
        保護者の方は、園や学校から届いた専用のURLを開いてください。
      </p>
    </MessagePage>
  );
}
