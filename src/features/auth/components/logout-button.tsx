import { Button } from "@/components/ui/button";

export function LogoutButton() {
  return (
    <form method="post" action="/api/logout">
      <Button type="submit" variant="secondary">
        ログアウト
      </Button>
    </form>
  );
}
