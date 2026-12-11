import Link from "next/link";
import type { ComponentProps } from "react";

export type ButtonVariant =
  "primary" | "secondary" | "danger" | "icon" | "arrow";

const baseClass =
  "inline-flex min-h-12 items-center justify-center rounded-lg border py-2 font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60";

// hover の色は、無効なボタン以外（有効なボタンとリンク）にだけ適用する。
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-primary px-6 text-surface not-disabled:hover:bg-primary-hover",
  secondary:
    "border-primary bg-surface px-6 text-primary not-disabled:hover:bg-primary-soft",
  danger:
    "border-transparent bg-danger px-6 text-surface not-disabled:hover:bg-danger-hover",
  // 絵だけのボタン（icon・arrow）。意味が伝わるよう、必ず aria-label を付ける。
  arrow:
    "w-12 shrink-0 border-primary bg-surface text-primary not-disabled:hover:bg-primary-soft",
  icon: "w-12 shrink-0 border-transparent text-muted not-disabled:hover:bg-primary-soft not-disabled:hover:text-danger",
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
