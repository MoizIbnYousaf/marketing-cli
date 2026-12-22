// mktg growth: the short answer that status, plan and the home screen share,
// so every door gives the same next step as `mktg grow`.

import { localDate } from "../local-date";
import { nextStep } from "./next";
import { loadGrowth, saveGrowth } from "./store";
import type { NextStep } from "./step";
import { paceOf } from "./sums";
import type { Move } from "./types";

export type GrowthSummary = {
  readonly goal: string | null;
  readonly now: number | null;
  readonly target: number | null;
  readonly by: string | null;
  readonly step: NextStep["step"];
  readonly who: NextStep["who"];
  readonly say: string;
  /** Skill the current move uses, when there is one. */
  readonly skill: string | null;
};

/** An unreadable file is said out loud here; `mktg grow` gives the details. */
export const growthSummary = async (cwd: string): Promise<GrowthSummary> => {
  const today = localDate();
  const loaded = await loadGrowth(cwd);
  if (!loaded.ok) {
    return { goal: null, now: null, target: null, by: null, step: "goal", who: "agent", say: loaded.message, skill: null };
  }
  const growth = loaded.value;
  const next = nextStep(growth, today);
  const pace = paceOf(growth, today);
  return {
    goal: growth.goal?.outcome ?? null,
    now: pace?.now ?? null,
    target: growth.goal?.target ?? null,
    by: growth.goal?.by ?? null,
    step: next.step,
    who: next.who,
    say: next.say,
    skill: growth.moves.find((m) => m.id === next.move)?.skill ?? null,
  };
};

/** Keep the words typed at init until they become a real goal with a number. */
export const rememberSaidGoal = async (cwd: string, said: string): Promise<void> => {
  const loaded = await loadGrowth(cwd);
  if (!loaded.ok || loaded.value.goal) return;
  await saveGrowth(cwd, { ...loaded.value, saidGoal: said.trim().slice(0, 300) }, localDate());
};

/** What a skill needs to know to do its part of the current move. It outranks the skill's own habits. */
export type MoveBrief = {
  readonly move: string;
  readonly goal: string;
  readonly for: string;
  readonly say: string;
  /** The finished work may claim only what this supports. */
  readonly proof: string;
  readonly limits: string | null;
  /** Words and names the owner ruled out. */
  readonly neverSay: readonly string[];
  readonly folder: string;
  readonly rule: string;
  /** What earlier moves taught, newest first. */
  readonly lessons: readonly string[];
};

const MAX_LESSONS = 5;

const lessonsFrom = (moves: readonly Move[]): readonly string[] =>
  moves
    .flatMap(({ name, result }) => (result ? [{ on: result.on, text: `${name} (${result.verdict}, ${result.strength}): ${result.learned}` }] : []))
    .sort((a, b) => b.on.localeCompare(a.on))
    .slice(0, MAX_LESSONS)
    .map(({ text }) => text);

/** The agreed message, when `skill` is the one chosen for the move being made. */
export const briefForSkill = async (cwd: string, skill: string): Promise<MoveBrief | null> => {
  const loaded = await loadGrowth(cwd);
  if (!loaded.ok) return null;
  const { goal, business, moves } = loaded.value;
  const move = moves.find((m) => m.skill === skill && (m.state === "agreed" || m.state === "made"));
  if (!goal || !move) return null;
  const { for: audience, say, proof } = move.message;
  return {
    move: move.name,
    goal: goal.outcome,
    for: audience,
    say,
    proof,
    limits: business?.limits ?? null,
    neverSay: business?.neverSay ?? [],
    folder: `marketing/${move.id}/`,
    rule: "Where this skill names another folder, tone, length or score, this brief wins. The questions it answers are not asked again.",
    lessons: lessonsFrom(moves),
  };
};
