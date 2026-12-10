import type { ReactNode } from "react";

type MessagePageProps = {
  title: string;
  children: ReactNode;
};

/** 中央のカードに短い案内だけを表示する画面（トップ、エラーなど）。 */
export function MessagePage({ title, children }: MessagePageProps) {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="flex w-full max-w-lg flex-col items-center gap-6 rounded-2xl border-t-4 border-brand bg-surface p-8 text-center [word-break:auto-phrase] shadow-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
