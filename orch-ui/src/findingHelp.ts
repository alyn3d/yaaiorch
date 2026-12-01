// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Plain-language help for the first-run checks (`orch doctor`): what a finding means for a run and what to do about
// it, for the banner's tooltips. Pure, so it can be unit-tested. The first line is the tooltip's heading.
import type { Finding } from "./types";

const lines = (...l: string[]) => l.join("\n");

/** Help for one finding, or null when there is none (an unknown name, or a finding that is fine). */
export function findingHelp(f: Pick<Finding, "name" | "level" | "detail">): string | null {
  if (f.level === "ok") return null;
  switch (f.name) {
    case "node":
      return lines("Node.js is too old", "YAAIORCH runs on Node.js 20 or newer. Install a current version from nodejs.org and restart the app.");
    case "claude":
      return lines(
        "Claude Code was not found",
        "Every agent is a Claude Code session, so nothing can run without it. Install Claude Code (claude.com/claude-code), then restart the app.",
      );
    case "claude login":
      return f.level === "fail"
        ? lines(
            "Claude Code is not logged in",
            'The agents use your Claude login. Open the Accounts page and press Log in (or run "claude auth login" in a terminal).',
          )
        : lines(
            "Login status unknown",
            "Claude Code did not say whether it is logged in. Runs may still work; if they fail at once, log in on the Accounts page.",
          );
    case "git":
      return lines(
        "Git is not installed",
        "YAAIORCH saves a checkpoint before each goal and commits every round, so you can always roll back. Without Git, agents edit your files with no safety net. Install Git and restart the app.",
      );
    case "repo":
      if (/not a git repo/.test(f.detail))
        return lines(
          "This folder is not a Git repository",
          'Without Git there are no checkpoints, commits or roll back: agents change your files directly. Run "git init" and make a first commit, or open a folder that is already a repository.',
        );
      if (/no commits/.test(f.detail))
        return lines(
          "The repository has no commits yet",
          "A checkpoint needs a commit to start from. Commit what is in the folder (even an empty README) and the check clears.",
        );
      if (/uncommitted/.test(f.detail))
        return lines(
          "Uncommitted changes in the folder",
          "A run starts from a clean state so its work can be told apart from yours and undone. Commit or stash your changes in your editor or Git tool. If they are left over from an unfinished goal, use Roll back to checkpoint.",
        );
      return null;
    case "checkpoints":
      return lines(
        "Checkpoints left from earlier runs",
        'A goal that did not finish cleanly leaves its checkpoint branch behind. Roll back to checkpoint returns to it; or delete old orchestrator branches with "orch prune". They do no harm meanwhile.',
      );
    case "checks":
      return f.level === "warn"
        ? lines(
            "No automatic checks found",
            'Checks are the commands YAAIORCH runs after each round to decide whether the work passed: tests, type checks, lint or a build. It looks for test, typecheck, lint and build scripts in package.json, or a "checks" list in .orchestrator/config.json. Without any, QA can only read the code and judge it, so mistakes are more likely to slip through. Add a test script, or ask a goal to set one up.',
          )
        : lines("The checks setting could not be read", 'Fix the "checks" entry in .orchestrator/config.json: it must map names to commands.');
    case "gate checks":
      return f.level === "warn"
        ? lines(
            "Agents could run the gate checks",
            "Gate checks are meant to be hidden from the agents, so they cannot tailor the work to them. One starts with the same command as an ordinary check, which agents may run. Give it a command of its own.",
          )
        : lines("The gate checks setting could not be read", 'Fix the "gateChecks" entry in .orchestrator/config.json: it must map names to commands.');
    case "browser":
      return lines(
        "Browser checks cannot run",
        "This repo has browser checks on: QA looks at the running web app in Chrome, Edge, Chromium or Brave. Install one of them (or turn browser checks off under Run settings).",
      );
    case "ollama":
      return lines(
        "Ollama is not ready",
        'This repo runs agents on a local model through Ollama (ollama.com). Start Ollama, or update it if it is older than 0.14, which is the first version Claude Code can talk to. If Ollama runs on another computer, set "local.baseUrl" (and "local.allowRemote") in .orchestrator/config.json.',
      );
    case "local model":
      if (/none set/.test(f.detail))
        return lines(
          "No local model chosen",
          'The hybrid and local power tiers need a local model. Pull one that calls tools well (qwen3-coder:30b is a good start), then run "orch local fit MODEL" and "orch local use" with the model it makes.',
        );
      if (/context/.test(f.detail))
        return lines(
          "The local model's context is too small",
          'Ollama loads models with 4096 tokens of context unless told otherwise, and Claude Code needs about 12,000 just for its own instructions. "orch local fit MODEL" makes a copy with 32k of context that fits your GPU; use that one.',
        );
      return lines(
        "The local model is missing",
        'Ollama does not have the model this repo names. Download it with "ollama pull MODEL", or pick another with "orch local use".',
      );
    case "local tools":
      return f.level === "warn"
        ? lines(
            "Tool calls not checked yet",
            'An agent works by calling tools (read, edit, search). Some models write the call as text instead, and then nothing happens. "orch local check MODEL" makes one short test call to find out.',
          )
        : lines(
            "This model cannot call tools",
            "It answered the test with the tool call written as text, so Claude Code cannot use it: the agent would never read or edit a file. Pick a model made for agents, such as qwen3-coder.",
          );
    case "pull requests":
      return lines(
        "Nowhere to push pull requests",
        'Pull requests are on, but the repo has no "origin" remote. Add one ("git remote add origin URL") or turn off Open pull request in Run settings.',
      );
    case "gh":
      return lines(
        "GitHub CLI missing or logged out",
        'Opening pull requests on GitHub, reading issues and watching CI go through the GitHub CLI (gh). Install it from cli.github.com and run "gh auth login" once. Pushing the branch works without it.',
      );
    default:
      return null;
  }
}

/** A one-click fix for a finding: log in, initialize Git, queue a goal that adds checks, or a page to install a tool. */
export type FindingFix =
  { kind: "login"; label: string } | { kind: "init-git"; label: string } | { kind: "checks"; label: string } | { kind: "link"; label: string; url: string };

const INSTALL: Record<string, string> = {
  node: "https://nodejs.org/en/download",
  claude: "https://docs.anthropic.com/en/docs/claude-code/setup",
  git: "https://git-scm.com/downloads",
  gh: "https://cli.github.com",
};

/** The fix offered next to a finding, or null. Uncommitted changes never get one: they are the user's work. */
export function findingFix(f: Pick<Finding, "name" | "level" | "detail">): FindingFix | null {
  if (f.level === "ok") return null;
  if (f.name === "claude login" && f.level === "fail") return { kind: "login", label: "Log in" };
  if (f.name === "repo" && /not a git repo|no commits/.test(f.detail)) return { kind: "init-git", label: "Initialize Git" };
  if (f.name === "checks" && f.level === "warn") return { kind: "checks", label: "Set up checks" };
  if (f.name === "gh" && /not logged in/.test(f.detail)) return null; // installed: "gh auth login" is the fix, in a terminal
  const url = INSTALL[f.name];
  return url ? { kind: "link", label: "Install", url } : null;
}

/** The goal "Set up checks" queues: tests (and the stack's other checks) that orch finds and runs after every round. */
export const CHECKS_GOAL =
  "Set up automated checks for this project: a test setup with the stack's usual tool and at least one real test of existing behaviour, " +
  "plus type checking and linting where the stack has them. If the project has a package.json, expose them as its test, typecheck and lint scripts. " +
  "Do not change how the app behaves.";
