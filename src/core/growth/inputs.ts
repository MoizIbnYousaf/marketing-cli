// mktg growth: the input each step takes, as a template to fill in. Shown in
// the next step, in --help, and again whenever an input is wrong.

export const INPUTS = {
  goal: '{"outcome":"<30 paying cafes by March 31>","metric":"<paying cafes>","start":<14>,"target":<30>,"by":"<YYYY-MM-DD>","customers":"<who buys today and where they came from>","hoursPerWeek":<4>,"monthlyBudget":<0>,"limits":"<what not to say or do, or leave out>","words":{"reach":"<site visits>","act":"<trials>","buy":"<paying cafes>"}}',
  numbers: '{"days":<30>,"now":<14>,"reach":<300 or null>,"act":<6 or null>,"buy":<1 or null>,"left":<0 or null>,"source":"<where the numbers come from>"}',
  focus: '{"stage":"<reach|act|buy|stay>","why":"<the counts that point here>"}',
  move: '{"name":"<a few words>","why":"<the evidence>","skill":"<skill name, or leave out when done by hand>","minutes":<90>,"cost":<0>,"expect":{"what":"<what you will count>","from":<0>,"to":<3>,"by":"<YYYY-MM-DD>"},"stopIf":"<the result that ends it>"}',
  agree: '{"for":"<who it is for>","say":"<the one thing it says>","proof":"<what shows it is true, or none yet>","agreedBy":"<who said yes>"}',
  made: '{"files":["<marketing/move-name/file.md>"]}',
  approve: '{"approvedBy":"<who read the final text and said yes>"}',
  live: '{"where":"<link, or what happened where>","on":"<YYYY-MM-DD, or leave out for today>","by":"<new date for the result, only when the old one is too close>"}',
  measure: '{"got":<number or null>,"count":<how many events it rests on>,"source":"<where the number comes from>","learned":"<one instruction for next time>","then":"<keep|change|stop>"}',
  drop: '{"because":"<why it is not worth finishing>"}',
} as const;

export type GrowAction = keyof typeof INPUTS;
export const GROW_ACTIONS = Object.keys(INPUTS) as readonly GrowAction[];
export const isGrowAction = (value: string): value is GrowAction => (GROW_ACTIONS as readonly string[]).includes(value);
