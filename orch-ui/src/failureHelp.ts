// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Why a goal failed, in plain words, and what to try next: shown under a failed run. Pure, so it can be unit-tested.
import type { RunView } from "./types";

export type FailureHelp = { title: string; text: string; tips: string[] };

const FAILED_TASK = ["FAILED", "PARTIAL", "PHANTOM", "UNKNOWN", "ERROR"];

/** For a finished, failed run; null while it runs or when it passed. */
export function failureHelp(run: Pick<RunView, "status" | "error" | "rounds" | "maxRounds">): FailureHelp | null {
  if (run.status !== "failed") return null;
  const error = run.error ?? "";
  const last = run.rounds.at(-1);

  if (/budget of .* used up/.test(error))
    return {
      title: "The goal ran out of budget",
      text: "Every agent call costs money, and this goal reached its Max $ before it passed.",
      tips: ["Raise Max $ in the goal box and run it again.", "Or pick a lower Power: cheaper models, more rounds for the same money."],
    };
  if (/usage limit|hit your .*limit/i.test(error))
    return {
      title: "Claude's usage limit was reached",
      text: "Your Claude plan allows only so much use per 5 hours and per week, and the goal stopped there.",
      tips: [
        'With "When the usage limit is hit" set to wait (Run settings), it carries on by itself after the reset.',
        "Otherwise run it again once the limit resets.",
      ],
    };
  if (/timed out after/.test(error))
    return {
      title: "An agent took too long",
      text: "An agent call has a time limit (30 minutes by default), so a stuck agent never runs forever. This one reached it.",
      tips: ["Split the goal into smaller goals.", "If an agent seemed to hang (waiting on a command or a server), say in the goal what it should not run."],
    };
  if (/uncommitted changes/.test(error))
    return {
      title: "The folder had uncommitted changes",
      text: "A run starts from a clean state, so its work can be told apart from yours and undone.",
      tips: [
        "Commit or stash your changes in your editor or Git tool, then run again.",
        "If they were left by an unfinished goal, use Roll back to checkpoint.",
      ],
    };
  if (/^Stopped before the goal finished/.test(error))
    return {
      title: "The run was stopped",
      text: "It ended before the goal finished: Stop was pressed, or the app or the computer closed.",
      tips: ["Run the goal again.", "Its changes so far stay in the folder: keep them, or use Roll back to checkpoint to undo them."],
    };
  if (error)
    return {
      title: "The run hit an error",
      text: "Something outside the agents' work stopped the goal (the message is above).",
      tips: ["Open Live output for the details.", "Check the warnings at the top of the page; a missing tool or login often causes this."],
    };

  // No error: the loop ran and the goal did not pass. Say why the loop gave up, then what the last round shows.
  const tips: string[] = [];
  if (last?.checks?.some((c) => !c.ok)) tips.push("A check (tests, lint, type check or build) still fails: the issues above show which.");
  if (last?.tasks.some((t) => t.status === "PHANTOM"))
    tips.push("An agent reported its task done but changed no file: describe that part of the goal more concretely.");
  else if (last?.tasks.some((t) => FAILED_TASK.includes(t.status))) tips.push("An agent could not finish its task: its card in the round shows what it said.");
  if (last?.reviews?.some((r) => !r.approved)) tips.push("A reviewer rejected the change: its issues are listed above.");

  if (last?.note?.startsWith("No progress again"))
    return {
      title: "The goal got stuck",
      text: "Two rounds in a row changed nothing or failed the same way, even after moving to stronger models, so the loop stopped instead of spending more.",
      tips: [
        ...tips,
        "Make the goal more specific: name the files, the behaviour, the expected result.",
        "Split it into smaller goals, or start it at a higher Power.",
      ],
    };
  if (run.rounds.length >= run.maxRounds)
    return {
      title: "It ran out of rounds",
      text: `Each round plans, builds and checks the work again. ${run.maxRounds} rounds were not enough to pass.`,
      tips: [...tips, "Raise Rounds in the goal box and run it again.", "Or split the goal: smaller goals pass in fewer rounds."],
    };
  return {
    title: "The goal did not pass",
    text: "QA or the checks did not accept the work.",
    tips: tips.length ? tips : ["See the issues above, adjust the goal, and run it again."],
  };
}
