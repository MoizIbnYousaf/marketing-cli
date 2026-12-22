// mktg growth: what a problem at each stage looks like, and the skills that fix it.
// tests/growth.test.ts checks every skill here ships in skills-manifest.json.

import type { Business, Stage } from "./types";

type StageGuide = {
  readonly label: string;
  readonly noun: string;
  readonly sign: string;
  readonly skills: readonly string[];
};

export const STAGE_GUIDE: Readonly<Record<Stage, StageGuide>> = {
  reach: {
    label: "Being found",
    noun: "people who found you",
    sign: "Too few of the right people ever see this. Almost every customer came from someone the owner knows.",
    skills: ["lead-generation", "social-campaign", "seo-content", "startup-launcher", "off-page-seo", "ads"],
  },
  act: {
    label: "The first step",
    noun: "people who took the first step",
    sign: "The right people arrive and leave without signing up, booking or asking.",
    skills: ["page-cro", "positioning-angles", "direct-response-copy", "lead-magnet"],
  },
  buy: {
    label: "Paying",
    noun: "new customers",
    sign: "People try it or ask about it, then do not buy.",
    skills: ["conversion-flow-cro", "email-sequences", "pricing-strategy", "direct-response-copy"],
  },
  stay: {
    label: "Staying",
    noun: "customers who left",
    sign: "Customers leave, so new ones only fill the gap.",
    skills: ["churn-prevention", "email-sequences", "referral-program"],
  },
};

/** Skills that spend money are left out when there is none to spend. */
const COSTS_MONEY = new Set(["ads"]);

export const skillsForStage = (stage: Stage, business: Business | null): readonly string[] =>
  STAGE_GUIDE[stage].skills.filter((skill) => !COSTS_MONEY.has(skill) || (business?.monthlyBudget ?? 0) > 0);

export const wordFor = (stage: Stage, business: Business | null): string =>
  business?.words[stage] ?? STAGE_GUIDE[stage].noun;
