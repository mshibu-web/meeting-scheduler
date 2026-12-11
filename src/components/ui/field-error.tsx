/** 入力欄の誤りの表示。id は、入力欄の aria-describedby と結び付ける場合に指定する。 */
export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-bold text-danger">
      <span aria-hidden="true">⚠ </span>
      {message}
    </p>
  );
}
