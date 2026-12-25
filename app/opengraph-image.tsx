import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import { loadOpeningRows } from "@/components/opening/data";
import { TICKS, WORK } from "@/components/ui/homework-drawing";

export const alt =
  "Three identical sheets of perfect homework, all two days late, with three different marks. Who gets the highest mark?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#15161a";
const ACTION = "#2446d6";
const PEN = "#cf2222";
const LINE = "#d5d8de";
const SQUARES = "#dbe4f7";

/** Squared paper, 42 px a square, as one path. */
const GRID = [
  ...Array.from({ length: 28 }, (_, i) => `M${(i + 1) * 42} 0V630`),
  ...Array.from({ length: 14 }, (_, i) => `M0 ${(i + 1) * 42}H1200`),
].join("");
/** A ring drawn by hand: the pen goes round once and overshoots. */
const RING =
  "M34 30C58 10 118 6 150 24C182 42 176 82 138 96C98 110 38 106 18 80C2 58 14 30 58 16C74 11 92 9 108 10";

/** The app's own typeface, as a format this renderer reads. Without it, the default is used. */
async function brandFont(): Promise<ArrayBuffer | null> {
  "use cache";
  cacheLife("max");
  try {
    const css = await fetch(
      "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@96,700",
    ).then((r) => r.text());
    const url = css.match(/src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/)?.[1];
    if (!url) return null;
    const file = await fetch(url);
    return file.ok ? await file.arrayBuffer() : null;
  } catch {
    return null;
  }
}

function Sheet({ mark }: { mark: string }) {
  return (
    <div style={{ display: "flex", position: "relative", width: 250, height: 325 }}>
      <div
        style={{
          display: "flex",
          width: 250,
          height: 325,
          borderRadius: 14,
          background: "#fff",
          boxShadow: "0 2px 4px rgba(20, 30, 70, 0.16), 0 14px 30px rgba(20, 30, 70, 0.16)",
        }}
      >
        <svg width="250" height="325" viewBox="0 0 120 156" fill="none">
          <path d="M11 92.5H109" stroke={LINE} strokeWidth="1" />
          <path d="M11 27.5H48" stroke={INK} strokeWidth="0.8" />
          <path d={WORK} stroke={ACTION} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d={TICKS} stroke={PEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <svg
        width="190"
        height="112"
        viewBox="0 0 190 112"
        fill="none"
        style={{ position: "absolute", left: 92, top: -26 }}
      >
        <path d={RING} fill="#fff" stroke={PEN} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div
        style={{
          position: "absolute",
          left: 92,
          top: -26,
          width: 190,
          height: 108,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: PEN,
          fontSize: 74,
          letterSpacing: -2,
        }}
      >
        {mark}
      </div>
    </div>
  );
}

export default async function Image() {
  const font = await brandFont();
  // The same saved result the opening shows. If it is missing, show no marks at all.
  const rows = loadOpeningRows() ?? [];

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "44px 48px 46px 84px",
          background: "#fafcff",
          color: INK,
        }}
      >
        <svg width="1200" height="630" viewBox="0 0 1200 630" fill="none" style={{ position: "absolute", left: 0, top: 0 }}>
          <path d={GRID} stroke={SQUARES} strokeWidth="1.5" />
          <path d="M50 0V630" stroke={PEN} strokeWidth="2.5" opacity="0.45" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 60, lineHeight: 1.1, letterSpacing: -1.8 }}>
          <div>Same perfect homework. Two days late.</div>
          <div style={{ color: ACTION }}>Who gets the highest mark?</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 36 }}>
            {rows.map((row) => (
              <Sheet key={row.label} mark={row.mark} />
            ))}
          </div>
          <div style={{ fontSize: 34, letterSpacing: -0.5 }}>Grade Appeal</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: "Bricolage", data: font, weight: 700, style: "normal" }] : undefined,
    },
  );
}
