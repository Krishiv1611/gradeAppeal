import type { ReactNode } from "react";

/** The policy's own words. Always serif, so nobody mistakes them for the app's. */
export function PolicyWords({
  children,
  size = "body",
}: {
  children: ReactNode;
  size?: "body" | "large";
}) {
  return (
    <span className="ga-policy-words" data-size={size}>
      {children}
    </span>
  );
}
