import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = { title: "管理者ログイン" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border-t-4 border-brand bg-surface p-8 shadow-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">管理者ログイン</h1>
        <LoginForm />
      </div>
    </main>
  );
}
