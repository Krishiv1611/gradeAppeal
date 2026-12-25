import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckScreen } from "@/components/check/check-screen";
import { geminiKey } from "@/lib/ai/provider";
import type { Sample } from "@/lib/contract";
import { loadSample } from "./load-sample";

export const metadata: Metadata = {
  title: "Check your grading rules | Grade Appeal",
  description: "Paste your grading rules. See where they contradict themselves, and fix the sentence that does it.",
};

const IDS: Sample["id"][] = ["handbook", "own-example", "uk-policy", "clean"];

export default function CheckPage({ searchParams }: PageProps<"/check">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Check searchParams={searchParams} />
    </Suspense>
  );
}

async function Check({ searchParams }: Pick<PageProps<"/check">, "searchParams">) {
  const wanted = (await searchParams).sample;
  const id = IDS.find((known) => known === wanted) ?? null;
  const loaded = id ? await loadSample(id) : null;
  // The address names the school, so it stays on the server. evidence/sources has it.
  const sample = loaded && { ...loaded, sourceUrl: "" };
  return <CheckScreen key={id ?? "own"} sample={sample} googleMayKeep={geminiKey() !== null} missingSample={id !== null && sample === null} />;
}
