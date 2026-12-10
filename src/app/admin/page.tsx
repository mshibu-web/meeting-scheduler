import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/queries";

export const metadata: Metadata = { title: "ダッシュボード" };

export default async function DashboardPage() {
  await requireAdmin();

  return (
    <>
      <h1 className="text-2xl font-bold">ダッシュボード</h1>
      {/* 案件の一覧と新規作成は、工程5で実装する。 */}
      <p className="mt-4">面談案件の作成機能は準備中です。</p>
    </>
  );
}
