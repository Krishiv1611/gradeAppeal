import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Caveat, Source_Serif_4 } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/ui";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  display: "swap",
});

/** The teacher's red pen. Short notes only. */
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: "700", display: "swap" });

const title = "Grade Appeal: find the unintended grade before a student does";
const description =
  "Paste a grading policy. Grade Appeal finds results you may not have meant, shows the exact words that cause them, and helps you fix them.";

export const metadata: Metadata = {
  title,
  description,
  applicationName: "Grade Appeal",
  openGraph: { title, description, siteName: "Grade Appeal", type: "website", locale: "en_US" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fbf7ee",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${sourceSerif.variable} ${caveat.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <a className="ga-skip" href="#content">
          Skip to content
        </a>
        <SiteHeader />
        <div id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </div>
        <SiteFooter />
      </body>
    </html>
  );
}
