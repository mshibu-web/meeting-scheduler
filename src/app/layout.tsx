import type { Metadata } from "next";
import { Noto_Sans_JP } from "next/font/google";
import "./globals.css";

const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  // 日本語の文字は分割配信されるため、先読みせず必要な分だけ読み込む。
  preload: false,
});

export const metadata: Metadata = {
  title: { default: "Meeting Scheduler", template: "%s | Meeting Scheduler" },
  description: "面談日程自動調整システム",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${notoSansJp.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
