// mktg growth: what "the one next step" looks like to an agent.

import type { Message, Stage } from "./types";

export const NEXT_STEPS = ["goal", "numbers", "focus", "move", "agree", "make", "approve", "publish", "measure", "wait"] as const;
export type NextStepName = typeof NEXT_STEPS[number];

export type NextStep = {
  readonly step: NextStepName;
  /** Whose turn it is. "owner" means stop and wait for their answer. */
  readonly who: "agent" | "owner";
  /** One sentence the agent can say to the owner as it is. */
  readonly say: string;
  readonly do: readonly string[];
  readonly ask?: readonly string[];
  readonly sums?: readonly string[];
  readonly stages?: readonly { readonly stage: Stage; readonly sign: string }[];
  readonly skills?: readonly string[];
  /** Files to put in front of the owner. */
  readonly show?: readonly string[];
  /** Lines of those files that make a claim, to read beside the proof. */
  readonly claims?: readonly string[];
  /** The three lines the owner is asked to say yes to. */
  readonly message?: Message;
  readonly proof?: string;
  readonly limits?: string;
  readonly move?: string;
  /** The day to come back, when there is nothing to do until then. */
  readonly until?: string;
  /** Saves the answer and returns the step after this one. */
  readonly command: string | null;
};
