# UI contract (frozen)

Components in `components/ui/`, all exported from `components/ui/index.ts`. Owned by the design-system stream. Everyone else imports them and never restyles them.

```ts
type Tag = "A" | "B" | "C";

// Two voices. Policy words are always serif; the app always speaks in sans.
PolicyWords({ children, size?: "body" | "large" })                 // serif wrapper
CauseMark({ tag?: Tag, children })                                  // <mark>: yellow, near-black text, 2px underline, tag
PolicyText({ text, marks: { start, end, tag?: Tag }[],              // whole policy with marks, overlaps handled
             scrollToFirst?: boolean })

HomeworkSheet({ mark?: string, tag?: Tag, size?: "sm" | "md" | "lg" }) // the signature drawing, always identical
Grade({ value: string, letter?: string, size?: "row" | "hero" | "side", tone?: "ink" | "muted" }) // tabular digits
CoverStrip({ covered: boolean, children, label: string })           // slides away; accessible name when covered

Button({ variant?: "primary" | "secondary" | "quiet", full?: boolean, ...button })
LinkButton({ href, variant?, full?, children })
ChoiceButtons({ choices: { id, label }[], onChoose(id), disabled? })
Disclosure({ summary: string, children })                           // "Add it up yourself"
Steps({ items: { id, label, state: "waiting" | "active" | "done" }[] })  // real progress, aria-live
Notice({ tone?: "plain" | "problem", title?: string, children })    // errors and "can't check this"
Provenance({ sample: Sample, onRunLive?: () => void })              // honest label for a sample
SiteHeader()                                                        // name + "Paste my own", on every page
CopyButton({ text: string, label: string })                         // then "Copied", announced
EffectDots({ dots: Affected[], onPick?(dot: Affected): void,         // "who pays": 100 dots, one per 20 students
             picked?: Affected, label: string })                     // lose, gain, same, unknown differ by SHAPE as well as tone. Never yellow.
SiteFooter()                                                        // "How it works" (/how) and the source code link
```

## Tokens (`app/globals.css`, as CSS variables and Tailwind theme names)

`--ink` near-black, `--paper` white, `--mark` #FFE45C (means "these exact words cause this result" and nothing else), `--action` ink blue, `--line` hairline, `--muted` secondary text (at least 4.5:1).
Fonts: `--font-policy` Source Serif 4, `--font-app` Bricolage Grotesque, both through `next/font/google`.

## Rules

- No gradients, purple, glass, robot icons, red pen, dashboards or cards across.
- Phone first: check 360, 768 and 1440 px. Tap areas at least 44 px. Focus is always visible.
- Everything works with reduced motion (show the end state) and forced colours.
- No school names anywhere in the app.
- Desktop is a single centred column, larger. Not two panes.
- Samples that are not recorded say: "Prepared in advance, not a live AI run. Results worked out by code, or by hand when there is no typed policy."
- Never show invented numbers. If data is missing, say what is missing.
