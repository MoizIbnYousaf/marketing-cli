// mktg growth: the input each step takes, as a template to fill in. Shown in
// the next step, in --help, and again whenever an input is wrong.

export const INPUTS = {
  goal: '{"outcome":"<40 paying members by June 30>","metric":"<paying members>","start":<25>,"target":<40>,"by":"<YYYY-MM-DD>","customers":"<who buys today, where they came from, and what the last few did just before>","hoursPerWeek":<5>,"monthlyBudget":<0>,"limits":"<what not to say or do, or leave out>","words":{"reach":"<site visits>","act":"<trial classes>","buy":"<new members>"}}',
  numbers: '{"days":<30>,"now":<25: the goal number today>,"reach":<450 or null>,"act":<12 or null>,"buy":<3 or null: only the new ones in those days>,"left":<1 or null>,"source":"<where the numbers come from>"}',
  focus: '{"stage":"<reach|act|buy|stay>","why":"<the counts that point here>"}',
  move: '{"name":"<a few words>","why":"<the evidence>","ruledOut":"<the other moves you weighed, and why each lost>","skill":"<skill name, or leave out when done by hand>","doneBy":"<owner|agent: who sends, posts or does it once approved>","minutes":<90: the time it takes the owner>,"cost":<0>,"expect":{"what":"<what you will count>","from":<0>,"to":<3>,"by":"<YYYY-MM-DD>"},"stopIf":"<the result that ends it>"}',
  agree: '{"for":"<who it is for>","say":"<the one thing it says>","proof":"<what shows it is true, or none yet>","agreedBy":"<the person who said yes>"}',
  made: '{"files":["<marketing/move-name/file.md>"],"review":{"by":"<who read it and did not write it>","found":"<what they checked against the proof and the limits, and what was fixed>"}}',
  approve: '{"approvedBy":"<the person who read the final text and said yes>"}',
  live: '{"where":"<link, or what happened where>","on":"<YYYY-MM-DD, or leave out for today>","by":"<new date for the result, only when the old one is too close>"}',
  progress: '{"got":<2 or null>,"count":<how many tries that is from: visits, calls, people reached>,"note":"<what has happened so far>"}',
  measure: '{"got":<number or null>,"count":<how many tries that is from: visits, calls, people reached>,"source":"<where the number comes from>","learned":"<one instruction for next time>","then":"<keep|change|stop>","endEarly":"<only before its date: why it is over>"}',
  drop: '{"because":"<why it is not worth finishing>"}',
} as const;

export type GrowAction = keyof typeof INPUTS;
export const GROW_ACTIONS = Object.keys(INPUTS) as readonly GrowAction[];
export const isGrowAction = (value: string): value is GrowAction => (GROW_ACTIONS as readonly string[]).includes(value);

/** The command that saves a step, ready to fill in. No template may hold an apostrophe. */
export const commandFor = (action: GrowAction, id?: string): string =>
  `mktg grow ${action}${id ? ` ${id}` : ""} --input '${INPUTS[action]}' --json`;
