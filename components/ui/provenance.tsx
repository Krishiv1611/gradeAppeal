import type { Sample } from "@/lib/contract";
import { Button } from "./button";

/** Fixed locale and time zone, so server and browser always agree. */
function day(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Says how a sample came to exist. Only a saved real run is called a recorded run. */
export function Provenance({ sample, onRunLive }: { sample: Sample; onRunLive?: () => void }) {
  const { provenance } = sample;
  return (
    <div className="ga-provenance">
      <p>
        {provenance.kind === "recorded"
          ? `Recorded run, ${day(provenance.at)}, ${provenance.model}`
          : `Prepared in advance, not a live AI run. Results worked out by ${sample.policy ? "code" : "hand"}.`}
      </p>
      {onRunLive ? (
        <Button variant="quiet" onClick={onRunLive}>
          Run it live
        </Button>
      ) : null}
    </div>
  );
}
