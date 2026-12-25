import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="ga-header">
      <Link href="/" className="ga-wordmark">
        Grade Appeal
      </Link>
      <Link href="/check?paste=1" className="ga-button" data-variant="quiet">
        Paste my own
      </Link>
    </header>
  );
}
