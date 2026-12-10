/** 複数の入力欄にまたがる誤りの表示。 */
export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-sm font-bold text-danger">
      <span aria-hidden="true">⚠ </span>
      {message}
    </p>
  );
}
