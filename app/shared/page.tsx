import type { Metadata } from "next";
import { Suspense } from "react";
import { SharedResult } from "./shared-result";

export const metadata: Metadata = {
  title: "A shared result | Grade Appeal",
  description: "A result that someone sent you. It is inside the link, and your browser works the marks out again.",
  robots: { index: false },
};

export default function SharedPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <SharedResult />
    </Suspense>
  );
}
