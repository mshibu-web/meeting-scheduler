import Link from "next/link";
import type { ComponentProps } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger";

const baseClass =
  "inline-flex min-h-12 items-center justify-center rounded-lg border px-6 py-2 font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60";

// hover の色は、無効なボタン以外（有効なボタンとリンク）にだけ適用する。
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-primary text-surface not-disabled:hover:bg-primary-hover",
  secondary:
    "border-primary bg-surface text-primary not-disabled:hover:bg-primary-soft",
  danger:
    "border-transparent bg-danger text-surface not-disabled:hover:bg-danger-hover",
};

// 見た目を統一するため className は受け取らない。配置は親要素で調整する。
type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  variant?: ButtonVariant;
};

export function Button({
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${baseClass} ${variantClasses[variant]}`}
      {...props}
    />
  );
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className"> & {
  variant?: ButtonVariant;
};

export function ButtonLink({ variant = "primary", ...props }: ButtonLinkProps) {
  return (
    <Link className={`${baseClass} ${variantClasses[variant]}`} {...props} />
  );
}
