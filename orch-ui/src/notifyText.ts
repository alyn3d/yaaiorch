// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Which run events deserve a desktop notification, and what it says. Pure, so it can be unit-tested.

type Ev = { type: string; [k: string]: unknown };

/** A notification for this event, or null. `repo`: the repo's folder name; `goal`: the goal being run, if known. */
export function notificationFor(repo: string, goal: string | undefined, e: Ev): { title: string; body: string } | null {
  const what = goal ? goal.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  switch (e.type) {
    case "goal_end":
      if (e.usageLimit) return null; // the waiting event says it better
      if (typeof e.proposed === "number")
        return {
          title: `${repo}: ${e.proposed ? `${e.proposed} goal${e.proposed === 1 ? "" : "s"} proposed` : "nothing new to propose"}`,
          body: e.proposed ? "From the task list, under Big brief: edit them, then queue them." : "The queue already has every open task-list item.",
        };
      return e.passed
        ? { title: `${repo}: goal passed`, body: what || "QA passed." }
        : { title: `${repo}: goal failed`, body: [what, typeof e.error === "string" ? e.error : ""].filter(Boolean).join("\n") || "QA did not pass." };
    case "refill": {
      if (e.stopped === "milestone")
        return {
          title: `${repo}: milestone ${typeof e.milestone === "string" ? `"${e.milestone}" ` : ""}done`,
          body: typeof e.next === "string" ? `Next up: "${e.next}". Run the queue again to start it.` : "Nothing is left on the task list.",
        };
      if (e.stopped) return { title: `${repo}: refilling stopped`, body: "Every goal of the last two refills from the task list failed." };
      const asks = Array.isArray(e.questions) ? (e.questions as { item?: unknown; question?: unknown }[]) : [];
      const askText = asks.map((q) => `${String(q.item)}: ${String(q.question)}`).join("\n");
      if (Array.isArray(e.ids) && e.ids.length)
        return {
          title: `${repo}: ${e.ids.length} goal${e.ids.length === 1 ? "" : "s"} from the task list`,
          body: ((Array.isArray(e.goals) ? e.goals.map(String).join("\n") : "") + (asks.length ? `\nNeeds you: ${askText}` : "")).slice(0, 300),
        };
      // Nothing to build, but items wait for an answer: that is news; plain "nothing new" is not.
      return asks.length ? { title: `${repo}: ${asks.length} task${asks.length === 1 ? " needs" : "s need"} you`, body: askText.slice(0, 300) } : null;
    }
    case "group_end":
      return e.ok
        ? { title: `${repo}: group goal passed`, body: what || "Both repos built and the integration passed." }
        : {
            title: `${repo}: group goal failed`,
            body: [what, typeof e.reason === "string" ? e.reason : ""].filter(Boolean).join("\n") || "The group run failed.",
          };
    case "group_approval_wait":
      return { title: `${repo}: group plan waiting for you`, body: "The coordinator's contract and goals: build them, edit them or send them back." };
    case "approval_wait":
      return { title: `${repo}: plan waiting for you`, body: typeof e.summary === "string" && e.summary ? e.summary : "Build it, edit it or send it back." };
    case "question_wait":
      return { title: `${repo}: agent needs your input`, body: typeof e.agent === "string" ? `${e.agent} has a question.` : "An agent has a question." };
    case "command_wait":
      // With --auto-commands Agent M checks it first: its command_review says whether you are needed.
      if (e.autoMode === true) return null;
      return {
        title: `${repo}: Agent M needs your approval`,
        body: `${typeof e.agent === "string" ? e.agent : "An agent"} wants to run: ${typeof e.command === "string" ? e.command.slice(0, 200) : "a command"}`,
      };
    case "command_review":
      // Only with --auto-commands (command_wait was quiet), and only when it is left to you.
      if (e.autoMode !== true || e.auto === true) return null;
      return {
        title: `${repo}: Agent M needs your approval`,
        body: typeof e.summary === "string" && e.summary ? `${e.summary}${typeof e.risk === "string" ? ` (${e.risk} risk)` : ""}` : "A command waits for you.",
      };
    case "waiting": {
      const until = typeof e.until === "number" ? new Date(e.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "later";
      return e.reason === "usage_cap"
        ? { title: `${repo}: paused at your usage cap`, body: `Continues after ${until}.` }
        : { title: `${repo}: Claude usage limit reached`, body: `Waiting until ${until}, then it carries on.` };
    }
    case "blocked":
      return { title: `${repo}: goal #${e.id} is blocked`, body: typeof e.note === "string" ? e.note : "A goal it needs failed." };
    case "loop_stop":
      return e.reason === "budget" ? { title: `${repo}: queue stopped`, body: "The loop budget is used up." } : null;
    default:
      return null;
  }
}
