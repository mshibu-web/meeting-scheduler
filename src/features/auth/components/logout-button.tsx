import { SubmitButton } from "@/components/ui/submit-button";
import { logout } from "../actions";

export function LogoutButton() {
  return (
    <form action={logout}>
      <SubmitButton variant="secondary" pendingLabel="ログアウト中…">
        ログアウト
      </SubmitButton>
    </form>
  );
}
