import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckScreen } from "@/components/check/check-screen";
import type { Sample } from "@/lib/contract";
import { loadSample } from "./load-sample";

export const metadata: Metadata = {
  title: "Check your grading rules | Grade Appeal",
  description: "Paste your grading rules. See where they contradict themselves, and fix the sentence that does it.",
};

const IDS: Sample["id"][] = ["handbook", "own-example", "uk-policy", "clean"];

export default function CheckPage({ searchParams }: PageProps<"/check">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="grid min-h-dvh place-items-center text-2xl font-bold">
          Opening the rules&hellip;
        </p>
      }
    >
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
  return <CheckScreen key={id ?? "own"} sample={sample} missingSample={id !== null && sample === null} />;
}
