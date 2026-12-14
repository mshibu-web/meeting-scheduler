import type { Metadata } from "next";
import Link from "next/link";
import { LogoutButton } from "@/features/auth/components/logout-button";

export const metadata: Metadata = {
  title: { default: "管理画面", template: "%s | Meeting Scheduler" },
};

// 画面を移動してもレイアウトは再実行されないため、本人確認は各ページで行う。
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <header className="border-b-4 border-accent bg-surface print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="text-lg font-bold">
            Meeting Scheduler 管理画面
          </Link>
          <LogoutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-4">{children}</main>
    </>
  );
}
