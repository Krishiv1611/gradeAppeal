/**
 * Short rules we made up, one per kind of problem. Each is sent to the live
 * check exactly as written here, so nothing about the answer is prepared.
 */
export const LIVE_EXAMPLES = [
  {
    id: "late-or-absent",
    label: "Late or absent?",
    line: "Two rules for late work. Do they fit together?",
    text: "Homework is marked out of 100. Late work from a student who was in class can earn at most 50. Late work after an unexcused absence earns 70 percent of its original score.",
  },
  {
    id: "rule-against-example",
    label: "Rule against example",
    line: "A penalty per day, and a worked example.",
    text: "Late work loses 10 points for each day it is late. For example, a paper worth 90 that is handed in three days late receives a 70.",
  },
  {
    id: "two-meanings",
    label: "Two meanings",
    line: "“Loses 5%.” Of what?",
    text: "Essays are marked out of 100. A late essay loses 5% for each day it is late.",
  },
] as const;
