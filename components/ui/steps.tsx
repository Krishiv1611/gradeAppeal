import { TICK } from "./handwriting";

type StepState = "waiting" | "active" | "done";

const SPOKEN: Record<StepState, string> = {
  waiting: "not started",
  active: "in progress",
  done: "done",
};

/** Real progress only: pass what has actually happened. */
export function Steps({ items }: { items: { id: string; label: string; state: StepState }[] }) {
  const active = items.find((item) => item.state === "active");
  const allDone = items.length > 0 && items.every((item) => item.state === "done");
  return (
    <div>
      <ol className="ga-steps">
        {items.map((item) => (
          <li
            key={item.id}
            data-state={item.state}
            aria-current={item.state === "active" ? "step" : undefined}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" />
              {item.state === "active" ? (
                <circle className="ga-step-progress" cx="12" cy="12" r="9.5" pathLength="100" />
              ) : null}
              {item.state === "done" ? <path d={TICK} transform="translate(6.4 6.8)" /> : null}
            </svg>
            <span>
              {item.label}
              <span className="sr-only">, {SPOKEN[item.state]}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="sr-only" role="status">
        {allDone ? "All steps done" : (active?.label ?? "")}
      </p>
    </div>
  );
}
