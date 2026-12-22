// mktg growth: the shape of marketing/growth.json, the one file that holds the
// goal, the numbers, what is holding growth back, and every move tried.

/** Where a customer can be lost, in the order they meet the business. */
export const STAGES = ["reach", "act", "buy", "stay"] as const;
export type Stage = typeof STAGES[number];
export const isStage = (value: unknown): value is Stage =>
  typeof value === "string" && (STAGES as readonly string[]).includes(value);

export type Goal = {
  readonly outcome: string;
  /** What the goal number counts, in the owner's words: "paying cafes". */
  readonly metric: string;
  readonly start: number;
  readonly target: number;
  readonly by: string;
  readonly setOn: string;
};

/** What the owner told us that decides which moves are possible. */
export type Business = {
  readonly customers: string;
  /** null until somebody says. */
  readonly hoursPerWeek: number | null;
  readonly monthlyBudget: number | null;
  readonly currency: string;
  readonly limits: string | null;
  /** Words and names the owner ruled out. Finished work that holds one is refused. */
  readonly neverSay: readonly string[];
  /** The owner's own words for each stage: {"act": "trials"}. */
  readonly words: Partial<Record<Stage, string>>;
};

/** One reading of the numbers. null always means "not known", never zero. */
export type Reading = {
  readonly on: string;
  /** The goal's metric when this was read, so a new goal never inherits an old number. */
  readonly metric: string;
  readonly days: number;
  readonly now: number | null;
  readonly reach: number | null;
  readonly act: number | null;
  readonly buy: number | null;
  readonly left: number | null;
  readonly source: string;
};

export type Focus = {
  readonly stage: Stage;
  readonly why: string;
  readonly on: string;
};

export type Message = {
  readonly for: string;
  readonly say: string;
  readonly proof: string;
};

export const MOVE_STATES = ["chosen", "agreed", "made", "approved", "live", "measured", "dropped"] as const;
export type MoveState = typeof MOVE_STATES[number];

export type Result = {
  readonly on: string;
  readonly got: number | null;
  /** How many tries it rests on: visits, calls, people reached. */
  readonly count: number | null;
  readonly source: string;
  readonly verdict: "worked" | "fell short" | "not known";
  readonly strength: "clear" | "early sign";
  /** "2.2 in 100, against 1.1 before", when both crowds were counted. */
  readonly share: string | null;
  readonly learned: string;
  readonly then: "keep" | "change" | "stop";
  /** Why it was judged before its date, when it was. */
  readonly endedEarly: string | null;
};

export type Move = {
  readonly id: string;
  readonly name: string;
  readonly stage: Stage;
  readonly why: string;
  /** The other moves weighed, and why each lost. */
  readonly ruledOut: string;
  readonly skill: string | null;
  /** Who sends, posts or does it once it is approved. */
  readonly doneBy: "owner" | "agent";
  /** The owner's time. */
  readonly minutes: number;
  /** Money it takes, in the owner's currency. */
  readonly cost: number;
  readonly expect: {
    readonly what: string;
    readonly from: number;
    /** The tries `from` was a share of, such as visits. null when it is a plain count. */
    readonly outOf: number | null;
    readonly to: number;
    readonly by: string;
  };
  readonly stopIf: string;
  readonly state: MoveState;
  readonly addedOn: string;
  readonly message: Message;
  /** Whoever said yes to the message. null while it is only proposed. */
  readonly agreedBy: string | null;
  readonly files: readonly string[];
  /** Whoever read the work without having written it, and what they found. */
  readonly review: { readonly by: string; readonly found: string } | null;
  /** Lines of the finished work that make a claim no rule can judge. The owner sees them beside the proof. */
  readonly claims: readonly string[];
  /** Files edited after the owner's yes. Worked out on every read, so an undone edit keeps the yes. */
  readonly changed: readonly string[];
  readonly approved: { readonly by: string; readonly on: string; readonly hashes: Readonly<Record<string, string>> } | null;
  readonly live: { readonly on: string; readonly where: string; readonly seen: string } | null;
  /** News before the date. It is not a verdict. */
  readonly soFar: { readonly on: string; readonly got: number | null; readonly count: number | null; readonly note: string } | null;
  readonly result: Result | null;
  readonly droppedBecause: string | null;
};

export type Growth = {
  readonly version: 1;
  /** What was typed as a goal before it had a number and a date. */
  readonly saidGoal: string | null;
  readonly goal: Goal | null;
  /** Goals this one replaced before they were reached or ran out, oldest first. */
  readonly goalChanges: readonly { readonly on: string; readonly by: string; readonly was: string }[];
  readonly business: Business | null;
  readonly readings: readonly Reading[];
  readonly focus: Focus | null;
  readonly moves: readonly Move[];
  /** The day the last step was saved. */
  readonly savedOn: string | null;
};

export const EMPTY_GROWTH: Growth = {
  version: 1,
  saidGoal: null,
  goal: null,
  goalChanges: [],
  business: null,
  readings: [],
  focus: null,
  moves: [],
  savedOn: null,
};

export type Outcome<T> = { readonly ok: true; readonly value: T } | {
  readonly ok: false;
  readonly message: string;
  /** True when the input is fine and it is this step's turn that has not come, or has passed. */
  readonly notNow?: boolean;
};
