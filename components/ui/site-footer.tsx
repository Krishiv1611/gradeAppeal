import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="ga-footer">
      <p>We test grading rules on students who don&rsquo;t exist, so real ones don&rsquo;t pay for the mistake.</p>
      <Link href="/how">How it works</Link>
      <Link href="/how#results">Test results</Link>
      <a href="https://github.com/Krishiv1611/gradeAppeal">Source code</a>
    </footer>
  );
}
