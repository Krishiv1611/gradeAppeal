import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="ga-header">
      <Link href="/" className="ga-wordmark">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="4.5" y="1.5" width="23" height="29" rx="4" fill="#fff" stroke="var(--ink)" strokeWidth="2.5" />
          <path d="M8 12.5h16v6H8z" fill="var(--mark)" />
          <path d="M9 8.5h8M8 19.5h16" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M11 25l3 2.5 7-6" stroke="var(--pen)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
        Grade Appeal
      </Link>
      <nav className="ga-nav" aria-label="Main">
        <Link href="/play">Fix the rules</Link>
        <Link href="/#more-rules">Real rules</Link>
        <Link href="/how">How it works</Link>
        <Link href="/how#results">Test results</Link>
      </nav>
      <Link href="/check?paste=1" className="ga-button" data-variant="primary" data-size="sm">
        Paste my own
      </Link>
    </header>
  );
}
