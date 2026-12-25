import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet";

export function Button({
  variant = "primary",
  full = false,
  type = "button",
  className,
  ...button
}: { variant?: Variant; full?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={className ? `ga-button ${className}` : "ga-button"}
      data-variant={variant}
      data-full={full}
      {...button}
    />
  );
}

export function LinkButton({
  href,
  variant = "primary",
  full = false,
  children,
}: {
  href: string;
  variant?: Variant;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <Link href={href} prefetch className="ga-button" data-variant={variant} data-full={full}>
      {children}
    </Link>
  );
}
