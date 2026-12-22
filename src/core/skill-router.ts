// mktg — Deterministic skill router (no LLM)
// Scores a natural-language prompt against manifest triggers + playbook
// phrases. Used by `mktg route` so agents get portable routing without a
// Claude Code session. The /cmo skill remains the richer LLM router; this
// table is the portable floor both should agree on.

import type { SkillsManifest } from "../types";
import { tokenize } from "./skill-lifecycle";

export type RouteConfidence = "high" | "medium" | "low" | "none";

export type RouteCandidate = {
  readonly skill: string;
  readonly score: number;
  readonly matchedTriggers: readonly string[];
};

export type RouteDecision = {
  readonly skill: string | null;
  readonly playbook: string | null;
  readonly confidence: RouteConfidence;
  readonly rationale: string;
  readonly matchedTriggers: readonly string[];
  readonly candidates: readonly RouteCandidate[];
  readonly nextCommand: string | null;
};

// Named /cmo playbooks (skills/cmo/rules/playbooks.md) with route phrases.
// A playbook hit routes to its entry skill and names the playbook so agents
// can follow the multi-step protocol in the /cmo rules.
// DRIFT LOCK: tests/skill-router.test.ts asserts this table stays in sync
// with the doc's numbered headings — update both in the same commit.
export const PLAYBOOKS: ReadonlyArray<{
  readonly name: string;
  readonly phrases: readonly string[];
  readonly entrySkill: string;
}> = [
  { name: "full-product-launch", phrases: ["full product launch", "launch a product", "product launch"], entrySkill: "launch-strategy" },
  { name: "content-engine", phrases: ["content engine", "ongoing content", "content machine"], entrySkill: "seo-content" },
  { name: "founder-voice-rebrand", phrases: ["founder voice", "rebrand voice", "voice rebrand"], entrySkill: "brand-voice" },
  { name: "conversion-audit", phrases: ["conversion audit", "audit my funnel", "cro audit"], entrySkill: "page-cro" },
  { name: "retention-recovery", phrases: ["retention recovery", "save churning", "win back customers"], entrySkill: "churn-prevention" },
  { name: "visual-identity", phrases: ["visual identity", "brand look", "design system"], entrySkill: "creative" },
  { name: "video-content", phrases: ["video content", "make videos", "video strategy"], entrySkill: "video-content" },
  { name: "email-infrastructure", phrases: ["email infrastructure", "email setup", "transactional email setup"], entrySkill: "send-email" },
  { name: "seo-authority-build", phrases: ["seo authority", "seo strategy", "organic traffic plan"], entrySkill: "keyword-research" },
  { name: "newsletter-launch", phrases: ["newsletter launch", "start a newsletter", "newsletter strategy"], entrySkill: "newsletter" },
  { name: "growth-loop", phrases: ["first 100 customers", "first customers", "more customers", "more users", "more paying", "bottleneck", "matters most", "grow it", "grow this", "grow my business", "grow my company", "grow my product", "grow my startup", "grow my app", "grow our business", "grow our company", "grow our product", "run the marketing", "run my marketing", "run our marketing", "do my marketing", "do the marketing", "marketing plan", "where were we", "where did we leave off", "what should i do", "what should we do", "what to do next", "what do i do next", "what did we do last week", "campaign did last week", "did it work", "is it working", "how is it going", "how are we doing", "what is working", "what s working", "this week s numbers", "hours a week"], entrySkill: "cmo" },
  { name: "studio-launch", phrases: ["studio launch", "open the dashboard", "launch the studio"], entrySkill: "cmo" },
];

const EXACT_HIT_SCORE = 3;
const SIMILARITY_HIT_SCORE = 1;
// Trigger-coverage threshold: share of the trigger's content tokens that
// appear in the prompt. Asymmetric on purpose — a longer natural sentence
// ("write a landing page for my saas") must not be penalised for filler
// tokens the way symmetric Jaccard penalises it.
const SIMILARITY_THRESHOLD = 0.6;
const STOPWORDS = new Set([
  "a", "an", "the", "my", "our", "your", "for", "to", "of", "on", "in", "with", "and", "or",
  "me", "us", "i", "we", "you", "it", "this", "that", "some", "please", "help", "can", "could",
  "would", "want", "need", "like", "do", "make", "write", "create", "build", "get", "give", "up",
]);

const contentTokens = (tokens: ReadonlySet<string>): Set<string> => {
  const out = new Set<string>();
  for (const t of tokens) if (!STOPWORDS.has(t)) out.add(t);
  return out;
};

/** |trigger ∩ prompt| / |trigger| over content tokens (0 when trigger is all stopwords). */
const triggerCoverage = (trigger: ReadonlySet<string>, prompt: ReadonlySet<string>): number => {
  const t = contentTokens(trigger);
  if (t.size === 0) return 0;
  let hit = 0;
  for (const tok of t) if (prompt.has(tok)) hit++;
  return hit / t.size;
};
const MAX_CANDIDATES = 3;
const MAX_MATCHED_TRIGGERS = 5;

const normalize = (text: string): string =>
  text.toLowerCase().replace(/[^a-z0-9\s/-]+/g, " ").replace(/\s+/g, " ").trim();

const matchPlaybook = (prompt: string): (typeof PLAYBOOKS)[number] | null => {
  for (const playbook of PLAYBOOKS) {
    for (const phrase of playbook.phrases) {
      if (prompt.includes(phrase)) return playbook;
    }
  }
  return null;
};

/**
 * Route a prompt to a skill. Pure function over the manifest — no I/O,
 * no LLM, safe for CI. Deterministic ordering: score desc, then
 * must-have tier first, then name asc.
 */
export const routePrompt = (
  rawPrompt: string,
  manifest: SkillsManifest,
): RouteDecision => {
  const prompt = normalize(rawPrompt);
  if (prompt.length === 0) {
    return {
      skill: null,
      playbook: null,
      confidence: "none",
      rationale: "Empty prompt — nothing to route.",
      matchedTriggers: [],
      candidates: [],
      nextCommand: null,
    };
  }

  const playbook = matchPlaybook(prompt);
  const promptTokens = tokenize(prompt);

  const candidates: RouteCandidate[] = [];
  for (const [name, entry] of Object.entries(manifest.skills)) {
    let score = 0;
    const matched: string[] = [];
    for (const trigger of entry.triggers) {
      const normalizedTrigger = normalize(trigger);
      if (normalizedTrigger.length === 0) continue;
      if (prompt.includes(normalizedTrigger)) {
        score += EXACT_HIT_SCORE;
        if (matched.length < MAX_MATCHED_TRIGGERS) matched.push(trigger);
        continue;
      }
      const similarity = triggerCoverage(tokenize(normalizedTrigger), promptTokens);
      if (similarity >= SIMILARITY_THRESHOLD) {
        score += SIMILARITY_HIT_SCORE;
        if (matched.length < MAX_MATCHED_TRIGGERS) matched.push(trigger);
      }
    }
    // Playbook entry skill gets a nudge so it wins ties against generic hits
    if (playbook && name === playbook.entrySkill) score += EXACT_HIT_SCORE;
    if (score > 0) {
      candidates.push({ skill: name, score, matchedTriggers: matched });
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const tierA = manifest.skills[a.skill]?.tier === "must-have" ? 0 : 1;
    const tierB = manifest.skills[b.skill]?.tier === "must-have" ? 0 : 1;
    if (tierA !== tierB) return tierA - tierB;
    return a.skill.localeCompare(b.skill);
  });

  const top = candidates[0];
  if (!top) {
    return {
      skill: null,
      playbook: playbook?.name ?? null,
      confidence: "none",
      rationale: playbook
        ? `Prompt matches the '${playbook.name}' playbook but no skill triggers — run /cmo for LLM routing.`
        : "No skill triggers matched. Load /cmo and let it choose. When the owner wants growth and named no task, `mktg grow --json` gives the next step.",
      matchedTriggers: [],
      candidates: [],
      nextCommand: null,
    };
  }

  const hasExactHit = top.score >= EXACT_HIT_SCORE;
  const confidence: RouteConfidence = hasExactHit ? "high" : top.score >= 2 ? "medium" : "low";
  const rationale = [
    playbook ? `Prompt matches the '${playbook.name}' playbook.` : null,
    `Top candidate '${top.skill}' (score ${top.score}) matched triggers: ${top.matchedTriggers.join(", ") || "(none)"}.`,
    confidence === "high"
      ? "Exact trigger phrase found in prompt."
      : confidence === "medium"
        ? "Similarity-only match — consider confirming with the user."
        : "Weak similarity match — consider /cmo for LLM routing.",
  ].filter(Boolean).join(" ");

  return {
    skill: top.skill,
    playbook: playbook?.name ?? null,
    confidence,
    rationale,
    matchedTriggers: top.matchedTriggers,
    candidates: candidates.slice(0, MAX_CANDIDATES),
    nextCommand: playbook?.name === "growth-loop" && top.skill === "cmo" ? "mktg grow --json" : `mktg run ${top.skill} --with-context --json`,
  };
};
