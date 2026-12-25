// Minimal API response types used by blood/window/*.window.ts (decoupled from studio/lib/types/).

export interface AeoNow {
  readonly busy: "asking" | "looking" | null;
  readonly stopped: readonly unknown[];
  readonly trouble: string | null;
  readonly [key: string]: unknown;
}

export interface CmoAgent {
  agent: string;
  app: string | null;
  since: string;
  state: string;
  doing: string;
}

export interface CmoNow {
  cmo: CmoAgent | null;
  agents: CmoAgent[];
}

export interface TalkAbout {
  page: string;
  label: string;
  words: string | null;
  post: number | null;
  made: { file: string; selector: string | null; nth: number } | null;
}

export interface TalkLine {
  id: number;
  who: "you" | "cmo";
  agent: string | null;
  text: string;
  about: TalkAbout | null;
  pictures: string[];
  place: string | null;
  choices: string[];
  state: "sent" | "seen" | "working" | "done" | null;
  changed: boolean;
  at: string;
}

export interface Talk {
  lines: TalkLine[];
  more: boolean;
}

export interface MadeOpen {
  id: string;
  path: string;
  kind: string;
  name: string;
  changedAt: string;
  bytes: number;
  look: string;
  version: string;
  seen: string | null;
  frame: string;
  needsMore: boolean;
  coming: boolean;
  before: { version: string; at: string; frame: string } | null;
  changes: unknown[];
}

export interface AgentRequest {
  id: number;
  text: string;
  state: string;
  postId: number | null;
  about: TalkAbout | null;
  pictures: string[];
  onItsWay?: { dueAt: string | null; canHold: boolean } | null;
  [key: string]: unknown;
}
