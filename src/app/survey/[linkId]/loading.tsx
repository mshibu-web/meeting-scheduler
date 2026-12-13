import { MessagePage } from "@/components/ui/message-page";

export default function SurveyLoading() {
  return (
    <MessagePage title="読み込み中…">
      <p role="status">しばらくお待ちください。</p>
    </MessagePage>
  );
}
