import { LinkButton, Notice } from "@/components/ui";
import styles from "./opening.module.css";

/** Shown when the saved handbook sample can't be read. Never invented marks. */
export function SampleUnavailable() {
  return (
    <main className={styles.page}>
      <h1 className={styles.question}>
        <span>Find the unintended grade</span> <span>before a student does.</span>
      </h1>
      <div className={styles.unavailable}>
        <Notice title="Sample unavailable">
          The saved handbook example could not be opened. You can still check your own rules.
        </Notice>
        <LinkButton href="/check?paste=1">Paste my own</LinkButton>
      </div>
    </main>
  );
}
