import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SampleSchema, type Sample } from "@/lib/contract";

/** Null when the file is missing or doesn't match the contract. The screen then says so. */
export async function loadSample(id: Sample["id"]): Promise<Sample | null> {
  "use cache"; // so a link can load a whole sample before anyone taps it
  const folder = join(process.cwd(), "evidence", "samples");
  // Written out in full, so the build can see which files to ship.
  const files: Record<Sample["id"], string> = {
    handbook: join(folder, "handbook.json"),
    "own-example": join(folder, "own-example.json"),
    "uk-policy": join(folder, "uk-policy.json"),
    clean: join(folder, "clean.json"),
  };
  try {
    const parsed = SampleSchema.safeParse(JSON.parse(await readFile(files[id], "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
