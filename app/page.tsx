import { Opening } from "@/components/opening/opening";
import { More } from "@/components/opening/more";
import { SampleUnavailable } from "@/components/opening/sample-unavailable";
import { loadMoreRules, loadOpeningRows } from "@/components/opening/data";
import { readResult } from "./how/results";

export default function Home() {
  const rows = loadOpeningRows();
  if (!rows) return <SampleUnavailable />;
  const test = readResult("test-c.json", [
    { label: "matched", at: "agreed" },
    { label: "compared", at: "evaluations" },
  ]);
  const matched = test.state === "ready" && !test.partial ? test.rows.map((row) => row.value).join(" of ") : null;
  return (
    <Opening rows={rows}>
      <More rules={loadMoreRules()} matched={matched} />
    </Opening>
  );
}
