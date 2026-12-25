import { Opening } from "@/components/opening/opening";
import { SampleUnavailable } from "@/components/opening/sample-unavailable";
import { loadOpeningRows } from "@/components/opening/data";

export default function Home() {
  const rows = loadOpeningRows();
  return rows ? <Opening rows={rows} /> : <SampleUnavailable />;
}
