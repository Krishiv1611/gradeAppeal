"use client";

import { useState } from "react";

/** One question's answers, equal in size: the app has no favourite. */
export function ChoiceButtons({
  choices,
  onChoose,
  disabled = false,
}: {
  choices: { id: string; label: string }[];
  onChoose: (id: string) => void;
  disabled?: boolean;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="ga-choices" role="group" aria-label="Choose one">
      {choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          className="ga-button ga-choice"
          data-variant="secondary"
          aria-pressed={chosen === choice.id}
          disabled={disabled}
          onClick={() => {
            setChosen(choice.id);
            onChoose(choice.id);
          }}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}
