import type { Metadata } from "next";
import { TokenReceiver } from "@/features/survey/components/token-receiver";

export const metadata: Metadata = {
  title: "面談日程のご案内",
  robots: { index: false, follow: false },
};

/** 個別URLの入口（S06）。全員に同じ画面を返し、トークンは画面側で取り出す。 */
export default function ReceivePage() {
  return <TokenReceiver />;
}
