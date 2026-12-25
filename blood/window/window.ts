// The native window of Studio, asked from outside and without a screen: find something by
// its role and name, press it, type, and read what stands there. It takes the place that
// Playwright has for the web screens. `app/door.blood` answers.
//
// Every window here is started with --asked, so none ever stands on somebody's screen,
// and with the empty home and the stand-ins of `studio/tests/ui/studio.ts`.

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { commandFolder } from "../../studio/tests/program";
import { STUDIO_PORT } from "../../studio/tests/ui/ports";
import { Studio, type Project } from "../../studio/tests/ui/studio";

export const PROGRAM = process.env.WINDOW_PROGRAM ?? join(import.meta.dir, "..", "bin", "studio");
/** Nobody answers here, so a test that forgets its stand-in reaches no real platform. */
const NOWHERE = "http://127.0.0.1:9";
/** Which `mktg` runs behind Studio: the one of MKTG_PROGRAM, or today's. */
const COMMAND = commandFolder(join(process.env.E2E_FOLDER!, "command"));
/** So long something may take to come. */
const PATIENCE = Number(process.env.WINDOW_PATIENCE ?? 8_000);

export type Role = "group" | "grid" | "scroll" | "list" | "row" | "heading" | "text" | "button" | "field" | "switch" | "dialog" | "embed";
export interface Part {
  id: string; parent: string; role: Role; name: string; value: string;
  /** In points from the upper left corner of the window. */
  x: number; y: number; w: number; h: number;
  is_on: boolean; is_open: boolean; is_chosen: boolean; is_off: boolean;
  /** Everything it says, with what lies in it. */
  says: string;
  inside: Part[];
}
interface Told {
  window: { page: string; is_night: boolean; focus: string; nodes: Omit<Part, "says" | "inside">[]; waits: number; why_down: string };
  /** What would lie over the window, or reach the person's Mac. */
  over: { is_open: boolean; words: string; name: string; copied: string[]; browsed: string[]; web: string | null; panel: string };
}

type Name = string | RegExp;
const fits = (text: string, name: Name): boolean => (typeof name === "string" ? text === name : name.test(text));
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

// `ui.engine.EV_*`: what the Mac sends.
const EV = { resize: 2, move: 3, down: 4, up: 5, scroll: 6, key: 7, text: 8 } as const;
const KEYS = { Tab: 9, Enter: 13, Escape: 27, Space: 32, Backspace: 127, Up: 63232, Down: 63233, Left: 63234, Right: 63235, Home: 63273, End: 63275, PageUp: 63276, PageDown: 63277 } as const;
const HELD = { cmd: 1, shift: 2, option: 4, ctrl: 8 } as const;
export type Key = keyof typeof KEYS;
type Held = keyof typeof HELD;
/** The Mac counts in sixteenths of a point. */
const at = (points: number): number => Math.round(points * 16);

/** What stands in the window at one moment. */
export class Seen {
  readonly parts: Part[];
  constructor(readonly told: Told) {
    const all = new Map<string, Part>();
    for (const node of told.window.nodes) all.set(node.id, { ...node, says: "", inside: [] });
    for (const part of all.values()) {
      const above = all.get(part.parent);
      if (above) { above.inside.push(part); part.x += above.x; part.y += above.y; }
    }
    this.parts = [...all.values()];
    for (const part of this.parts.toReversed()) {
      const own = [part.name, part.role === "text" ? "" : part.value].filter(Boolean);
      const within = part.inside.map((one) => one.says).filter(Boolean).join(" ");
      part.says = own.length > 0 && within !== "" && own.join(" ").includes(within) ? own.join(" ") : [...own, within].filter(Boolean).join(" ");
    }
  }
  /** Its name for a person who only hears it. */
  static named(part: Part): string {
    const own = part.role === "text" ? part.name : part.name || part.value;
    return (own || (["button", "row", "switch", "heading"].includes(part.role) ? part.says : "")).replaceAll("\u00a0", " ");
  }
  all(role: Role | null, name: Name = /./, inside?: Part): Part[] {
    // On another page the same thing has another number.
    const it = inside && (this.parts.find((p) => p.id === inside.id) ?? this.parts.find((p) => p.role === inside.role && Seen.named(p) === Seen.named(inside)));
    const within = inside ? new Set(under(it)) : null;
    return this.parts.filter((p) => (role === null || p.role === role) && fits(Seen.named(p), name) && (!within || within.has(p)));
  }
  get focus(): Part | undefined { return this.parts.find((p) => p.id === this.told.window.focus); }
  /** Every word, from top to bottom. */
  wordsIn(inside?: Part): string { return (inside ? this.all("text", /[^]/, inside) : this.parts.filter((p) => p.role === "text")).map((p) => p.value || p.name).join("\n").replaceAll("\u00a0", " "); }
  get words(): string { return this.wordsIn(); }
}
function under(part: Part | undefined): Part[] { return part ? part.inside.flatMap((one) => [one, ...under(one)]) : []; }

export class Window extends Studio {
  private child: ChildProcess | null = null;
  private lines: string[] = [];
  private waiting: ((line: string) => void)[] = [];
  private out = "";
  private rest = "";
  private flags: string[] = [];
  /** The real window of the Mac, which nobody sees: for what the Mac draws itself, such as the pages of the CMO. */
  private isUnseen = false;
  private size = { wide: 1280, high: 860 };

  static async open(project: Project = {}, look: { wide?: number; high?: number; night?: boolean; at?: string; flags?: string[]; unseen?: boolean } = {}): Promise<Window> {
    const window = new Window();
    // The home is the same for every test of a part, and what one left unsent is not of the next.
    rmSync(join(process.env.E2E_FOLDER!, "home", "Library", "Application Support", "Marketing Studio"), { recursive: true, force: true });
    window.size = { wide: look.wide ?? 1280, high: look.high ?? 860 };
    window.isUnseen = look.unseen ?? false;
    window.flags = ["--wide", String(window.size.wide), "--high", String(window.size.high), look.night ? "--night" : "--day", ...(look.flags ?? [])];
    await window.start({ ...project, env: { MKTG_CLI_ROOT: COMMAND, MKTG_DISCORD_API: NOWHERE, MKTG_SLACK_API: NOWHERE, MKTG_BROWSER: "none", ...project.env } });
    if (look.at) await window.go(look.at);
    return window;
  }

  /** The window holds Studio, so starting one starts the other. */
  override async run(): Promise<void> {
    const env = this["env"];
    this.child = spawn(PROGRAM, [this.isUnseen ? "--unseen" : "--asked", ...this.flags], { cwd: this.folder, env, stdio: ["pipe", "pipe", "pipe"] });
    this.child.stdout!.setEncoding("utf8").on("data", (text: string) => this.hear(text));
    this.child.stderr!.setEncoding("utf8").on("data", (text: string) => { this.out += text; });
    this.child.once("exit", () => { for (const one of this.waiting.splice(0)) one('{"gone":true}'); });
    await this.when("Studio answers", async () => (await fetch(`http://127.0.0.1:${STUDIO_PORT}/api/health`).then((r) => r.ok, () => false)) || null, 20_000);
  }
  private hear(text: string): void {
    const lines = (this.rest + text).split("\n");
    this.rest = lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith("{")) { this.out += `${line}\n`; continue; }
      const next = this.waiting.shift();
      if (next) next(line); else this.lines.push(line);
    }
  }
  /** Asks the door for one thing. It answers when the window has drawn what came of it. */
  async ask<T = Told>(what: object): Promise<T> {
    const { child } = this;
    if (!child || child.exitCode !== null || child.signalCode !== null) throw new Error(`The window is gone (${child?.exitCode ?? child?.signalCode ?? "never opened"})\n${this.out}`);
    const line = new Promise<string>((done) => this.waiting.push(done));
    child.stdin!.write(`${JSON.stringify(what)}\n`);
    const answer = JSON.parse(await line);
    if (answer.error) throw new Error(`The door refuses ${JSON.stringify(what).slice(0, 200)}: ${answer.error}`);
    if (answer.gone) throw new Error(`The window is gone (${child.exitCode ?? child.signalCode})\n${this.out}`);
    return answer as T;
  }
  /** Closes it as a person does, and gives back what it printed. */
  override async stop(): Promise<string> {
    const { child } = this;
    this.child = null;
    if (child && child.exitCode === null && child.signalCode === null) {
      const gone = new Promise((done) => child.once("exit", done));
      const kill = setTimeout(() => { this.out += "\nIt did not close by itself"; child.kill("SIGKILL"); }, 12_000);
      child.stdin!.write('{"ask":"close"}\n');
      await gone;
      clearTimeout(kill);
    }
    return this.out;
  }
  /** Ends it in the middle, as a crash would. */
  async kill(): Promise<void> {
    const { child } = this;
    this.child = null;
    this.rest = "";
    this.lines.length = 0;
    // A process killed mid-request cannot answer. Resolve its waiters the
    // same way as the exit handler, before any new child can inherit them.
    for (const reply of this.waiting.splice(0)) reply('{"gone":true}');
    if (!child || child.exitCode !== null) return;
    const gone = new Promise((done) => child.once("exit", done));
    child.kill("SIGKILL");
    await gone;
  }
  get code(): number | null { return this.child?.exitCode ?? null; }

  seen = async (): Promise<Seen> => new Seen(await this.ask({ ask: "read" }));
  /** Looks until it is so. */
  async when<T>(what: string, look: () => Promise<T | null | undefined | false>, ms = PATIENCE): Promise<T> {
    const end = Date.now() + ms;
    for (;;) {
      const found = await look();
      if (found) return found;
      if (Date.now() > end) throw new Error(`Not in ${ms / 1000} s: ${what}${this.child ? `\n--- the window ---\n${await this.seen().then((s) => `${s.told.window.page}\n${s.words}`, (e) => String(e))}` : ""}`);
      await sleep(30);
    }
  }

  find = (role: Role | null, name: Name, inside?: Part): Promise<Part> =>
    this.when(`${role ?? "something"} ${name}`, async () => (await this.seen()).all(role, name, inside)[0]);
  /** It is not there, or goes away. */
  none = (role: Role | null, name: Name, inside?: Part): Promise<true> =>
    this.when(`no ${role ?? "something"} ${name}`, async () => (await this.seen()).all(role, name, inside).length === 0);
  says = (text: Name, inside?: Part): Promise<true> =>
    this.when(`the words ${text}`, async () => {
      const seen = await this.seen();
      const all = seen.wordsIn(inside);
      return typeof text === "string" ? all.includes(text) : text.test(all);
    });
  /** A post in the feed, or the one that is open. */
  card = (title: string): Promise<Part> => this.find("group", title);
  focus = async (): Promise<string> => { const part = (await this.seen()).focus; return part ? Seen.named(part) : ""; };

  events = (events: number[][]): Promise<Told> => this.ask({ ask: "events", events });
  async point(x: number, y: number): Promise<void> { await this.events([[EV.move, 0, at(x), at(y)]]); }
  /** Presses this very part, where it stands now. */
  async pressOn(part: Part): Promise<void> {
    const [x, y] = [at(part.x + part.w / 2), at(part.y + part.h / 2)];
    await this.events([[EV.move, 0, x, y], [EV.down, 0, x, y], [EV.up, 0, x, y]]);
  }
  /** Its place once nothing moves any more, brought into sight. */
  async still(role: Role | null, name: Name, inside?: Part): Promise<Part> {
    let was = await this.find(role, name, inside);
    let turned = false;
    for (let n = 0; n < 200; n++) {
      const seen = await this.seen();
      const now = seen.all(role, name, inside)[0] ?? was;
      const scroll = above(seen, now, "scroll");
      const middle = now.y + now.h / 2;
      // The field for a word lies over the foot of a page, so the last points are no place to press.
      const isOut = scroll && (middle < scroll.y + 8 || middle > scroll.y + scroll.h - 8);
      if (scroll && (isOut || (!turned && middle > scroll.y + scroll.h - 90))) {
        turned = true;
        await this.events([[EV.move, 0, at(scroll.x + scroll.w / 2), at(scroll.y + scroll.h / 2)], [EV.scroll, 0, 0, at(scroll.y + scroll.h / 2 - middle)]]);
      } else if (now.x === was.x && now.y === was.y && now.w === was.w && n > 0) return now;
      was = now;
      await sleep(16);
    }
    throw new Error(`${role} ${name} does not stand still`);
  }
  /** Presses it with the pointer. */
  async press(role: Role | null, name: Name, inside?: Part): Promise<void> {
    await this.pressOn(await this.still(role, name, inside));
  }
  button = (name: Name, inside?: Part): Promise<void> => this.press("button", name, inside);
  async key(key: Key | string, ...held: Held[]): Promise<void> {
    const mods = held.reduce((all, one) => all | HELD[one], 0);
    if (key in KEYS) await this.events([[EV.key, mods, KEYS[key as Key], 0]]);
    else await this.events([...key].map((letter) => [EV.text, mods, 0, letter.codePointAt(0)!]));
  }
  /** Types into what has the keyboard: a field of the window, or the words the Mac holds. */
  async type(text: string): Promise<void> {
    const letters = [...text];
    for (let from = 0; from < letters.length; from += 100) await this.events(letters.slice(from, from + 100).map((letter) => [EV.text, 0, 0, letter.codePointAt(0)!]));
  }
  /** Fills a field that has a name. */
  async fill(name: Name, text: string, inside?: Part): Promise<void> {
    await this.press("field", name, inside);
    await this.key("a", "cmd");
    await this.key("Backspace");
    await this.type(text);
  }
  /** The words that lie over the window: what stands in them now, and what their keys say. */
  over = async (): Promise<Told["over"]> => (await this.ask({ ask: "read" })).over;
  rewrite = (text: string): Promise<Told> => this.ask({ ask: "words", text });
  /** A press at this point of the window as the Mac itself brings it, so what lies over the window gets it. */
  async pressAt(x: number, y: number): Promise<void> {
    await this.ask({ ask: "mac", events: [[5, x, y, 0, 0]] });
    await this.ask({ ask: "mac", events: [[1, x, y, 0, 0], [2, x, y, 0, 0]] });
  }
  /** How long each of these events takes until the picture with it is drawn, in ms. */
  times = async (events: number[][]): Promise<number[]> => (await this.ask<{ took: number[] }>({ ask: "time", events })).took.map((ns) => ns / 1e6);
  panel = (line: string): Promise<Told> => this.ask({ ask: "say", text: line });
  go = (path: string): Promise<Told> => this.ask({ ask: "go", text: path });
  light = (night: boolean): Promise<Told> => this.ask({ ask: "light", is_night: night });
  resize = (wide: number, high: number): Promise<Told> => this.events([[EV.resize, 0, at(wide), at(high)]]);
  async picture(file: string): Promise<void> { await this.ask({ ask: "picture", file }); }
  /** How long the window needs to answer when it has nothing to do for it. What is longer is a pause. */
  async beat(): Promise<number> { const from = performance.now(); await this.ask({ ask: "beat" }); return performance.now() - from; }
  readText = (path: string): string => (existsSync(join(this.folder, path)) ? readFileSync(join(this.folder, path), "utf8") : "");
}

/** The next thing of this role that holds it. */
function above(seen: Seen, part: Part, role: Role): Part | undefined {
  for (let at = seen.parts.find((p) => p.id === part.parent); at; at = seen.parts.find((p) => p.id === at!.parent)) if (at.role === role) return at;
  return undefined;
}

/** When posts go out, so the first one made is the first one shown. */
export const inDays = (days: number): { dueAt: string } => ({ dueAt: new Date(Date.now() + days * 86_400_000).toISOString() });
/** Later than a second press by accident. */
export const later = (): Promise<void> => sleep(600);
