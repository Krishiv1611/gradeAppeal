import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Kit } from "./kit";

export const metadata: Metadata = {
  title: "Component kit | Grade Appeal",
  robots: { index: false },
};

/** A specimen page for us, not part of the app. */
export default function KitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Kit />;
}
