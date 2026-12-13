import Link from "next/link";
import type { ComponentProps } from "react";

export type ButtonVariant =
  "primary" | "secondary" | "danger" | "icon" | "arrow";

/**
 * 大きさ。compact は一覧の各行に並べるボタン用で、高さをそろえ、幅は親要素に合わせる
 * （列をそろえるため、親要素で幅を決める）。
 */
export type ButtonSize = "default" | "compact";

const baseClass =
  "inline-flex items-center justify-center rounded-lg border font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

// hover の色は、無効なボタン（disabled・aria-disabled）以外にだけ適用する。
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-primary text-surface not-disabled:not-aria-disabled:hover:bg-primary-hover",
  secondary:
    "border-primary bg-surface text-primary not-disabled:not-aria-disabled:hover:bg-primary-soft",
  danger:
    "border-transparent bg-danger text-surface not-disabled:not-aria-disabled:hover:bg-danger-hover",
  // 絵だけのボタン（icon・arrow）。意味が伝わるよう、必ず aria-label を付ける。
  arrow:
    "shrink-0 border-primary bg-surface text-primary not-disabled:not-aria-disabled:hover:bg-primary-soft",
  icon: "shrink-0 border-transparent text-muted not-disabled:not-aria-disabled:hover:bg-primary-soft not-disabled:not-aria-disabled:hover:text-danger",
};

const isIconOnly = (variant: ButtonVariant) =>
  variant === "icon" || variant === "arrow";

function sizeClass(variant: ButtonVariant, size: ButtonSize) {
  if (isIconOnly(variant))
    return size === "compact" ? "size-10" : "min-h-12 w-12";
  return size === "compact"
    ? "min-h-10 w-full px-3 py-1 text-sm whitespace-nowrap"
    : "min-h-12 px-6 py-2";
}

// 見た目を統一するため className は受け取らない。配置は親要素で調整する。
type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = "primary",
  size = "default",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${baseClass} ${variantClasses[variant]} ${sizeClass(variant, size)}`}
      {...props}
    />
  );
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className"> & {
  variant?: ButtonVariant;
};

export function ButtonLink({ variant = "primary", ...props }: ButtonLinkProps) {
  return (
    <Link
      className={`${baseClass} ${variantClasses[variant]} ${sizeClass(variant, "default")}`}
      {...props}
    />
  );
}
