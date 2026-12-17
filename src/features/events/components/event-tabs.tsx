import Link from "next/link";
import { BackToEventList } from "./back-to-event-list";

const TABS = [
  { key: "settings", label: "面談設定", path: "settings" },
  { key: "responses", label: "名簿・回答", path: "responses" },
  { key: "schedule", label: "日程調整", path: "schedule" },
] as const;

export type EventTab = (typeof TABS)[number]["key"];

type EventTabsProps = { eventId: string; title: string; current: EventTab };

/** 案件の中の画面を切り替えるタブ。一覧へ戻るリンクと案件名も表示する。 */
export function EventTabs({ eventId, title, current }: EventTabsProps) {
  return (
    <div className="mb-6 flex flex-col gap-3">
      <BackToEventList />
      <p className="font-bold wrap-anywhere text-muted">{title}</p>
      <nav aria-label="案件の画面">
        <ul className="flex gap-1 border-b-2 border-border">
          {TABS.map((tab) => {
            const isCurrent = tab.key === current;
            return (
              <li key={tab.key} className="-mb-0.5">
                <Link
                  href={`/admin/${eventId}/${tab.path}`}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`flex min-h-12 items-center rounded-t-lg border-b-4 px-4 font-bold focus-visible:outline-3 focus-visible:outline-primary ${
                    isCurrent
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted hover:bg-primary-soft hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
