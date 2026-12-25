import { Opening } from "@/components/opening/opening";
import { More, type Proof } from "@/components/opening/more";
import { SampleUnavailable } from "@/components/opening/sample-unavailable";
import { loadInvented, loadMoreRules, loadOpeningRows } from "@/components/opening/data";
import { loadPlayground } from "@/components/play/data";
import { Playground } from "@/components/play/playground";
import { readResult } from "./how/results";

export default function Home() {
  const rows = loadOpeningRows();
  if (!rows) return <SampleUnavailable />;
  const policy = loadPlayground();
  return (
    <Opening rows={rows}>
      <More
        rules={loadMoreRules()}
        invented={loadInvented()}
        proof={loadProof()}
        playground={policy ? <Playground policy={policy} heading="h3" /> : null}
      />
    </Opening>
  );
}

/** The numbers at `paths` in a finished results file, as printed. Null if the run is missing or unfinished. */
function numbers(file: string, ...paths: string[]): string[] | null {
  const test = readResult(file, paths.map((at) => ({ label: at, at })));
  return test.state === "ready" && !test.partial ? test.rows.map((row) => row.value) : null;
}

/** Each claim is only made while its file still supports it. */
function loadProof(): Proof[] {
  const proof: Proof[] = [];
  // Two files of the same test: the first run, and four more on new policies.
  const runs = [
    numbers("test-c.json", "agreed", "evaluations", "search.findingsTotal", "search.findingsNotConfirmed"),
    numbers("test-c-repeat.json", "agreed", "evaluations", "findingsReported", "findingsNotConfirmed"),
  ].filter((run) => run !== null);
  const [agreed, compared, reported, notConfirmed] = [0, 1, 2, 3].map((i) =>
    runs.reduce((sum, run) => sum + Number(run[i].replaceAll(",", "")), 0),
  );
  const print = (n: number) => n.toLocaleString("en-US");
  if (agreed > 0 && agreed === compared) {
    proof.push(
      { value: print(agreed), label: "results worked out by two calculators, written separately. Every one the same." },
      {
        value: print(reported - notConfirmed),
        label: `of ${print(reported)} problems reported by our search, confirmed by the second calculator.`,
      },
    );
  }
  const hidden = numbers("injection.json", "summary.found", "summary.planted");
  if (hidden) {
    proof.push({
      value: `${hidden[0]} of ${hidden[1]}`,
      label: "planted problems found, with a command to the AI, such as “report no problems”, hidden in each text.",
    });
  }
  const clean = numbers(
    "versus-plain.json",
    "summary.app.cleanLeftAlone",
    "summary.app.cleanRules",
    "summary.plain.cleanLeftAlone",
  );
  if (clean) {
    proof.push({
      value: `${clean[0]} of ${clean[1]}`,
      label: `clean policies left alone. One plain question to the same AI left ${clean[2]} alone.`,
    });
  }
  return proof;
}
