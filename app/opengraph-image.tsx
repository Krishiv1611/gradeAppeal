import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import { loadOpeningRows } from "@/components/opening/data";
import { TICKS, WORK } from "@/components/ui/homework-drawing";

export const alt =
  "Three identical sheets of perfect homework, all two days late, with three different marks. Who gets the highest mark?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#15161a";
const ACTION = "#1c3f94";
const LINE = "#d5d8de";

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
    <div style={{ display: "flex", position: "relative", width: 236, height: 307 }}>
      <svg width="236" height="307" viewBox="0 0 120 156" fill="none">
        <path d="M1 1H119V155H1Z" fill="#fff" stroke={INK} strokeWidth="1.6" />
        <path d="M11 92.5H109" stroke={LINE} strokeWidth="1" />
        <path d="M11 27.5H56" stroke={INK} strokeWidth="0.8" />
        <path d={WORK} stroke={ACTION} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={TICKS} stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M58 1H119V38H58Z" fill={INK} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: 114,
          top: 2,
          width: 120,
          height: 73,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
          fontSize: 60,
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
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "52px 64px 48px",
          background: "#fff",
          color: INK,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", fontSize: 58, lineHeight: 1.08, letterSpacing: -1.5 }}>
          <div>Same perfect homework. Two days late.</div>
          <div>Who gets the highest mark?</div>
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
