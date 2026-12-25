"use client";

import { useState } from "react";
import { Button, Grade } from "@/components/ui";
import type { Invented } from "./data";
import styles from "./more.module.css";

/** Made-up students walking past. Every mark is worked out by our calculator, not typed in. */
export function InventedLine({ students }: { students: Invented[] }) {
  const [still, setStill] = useState(false);
  return (
    <>
      <div className={styles.line} data-still={still}>
        {/* The second copy only makes the line endless. */}
        {[false, true].map((copy) => (
          <ul key={String(copy)} aria-hidden={copy || undefined}>
            {students.map(({ facts, result }) => (
              <li key={facts.join()}>
                <svg viewBox="0 0 48 56" aria-hidden="true">
                  <circle cx="24" cy="17" r="11" />
                  <path d="M5 54C5 40 13 34 24 34s19 6 19 20" />
                </svg>
                <p>
                  {facts.map((fact) => (
                    <span key={fact}>{fact} </span>
                  ))}
                </p>
                <Grade value={result} />
              </li>
            ))}
          </ul>
        ))}
      </div>
      <div className={styles.lineControl}>
        <Button variant="quiet" onClick={() => setStill(!still)}>
          {still ? "Let them walk on" : "Stop the line"}
        </Button>
      </div>
    </>
  );
}
