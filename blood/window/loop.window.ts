// The loop between the person in the window and an agent that follows: `mktg cmo listen --follow`, in a process of its own.
// Everything that is ended here is killed in the middle, as a crash would, and nothing that was said may be lost or come twice.

import { afterEach, expect, test } from "bun:test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mktgCommand } from "../../tests/helpers/program";
import type { CmoNow, Talk } from "./types";
import { Window } from "./window";

type Line = { n: number; kind: string; id?: number; text?: string; again?: boolean; studio?: boolean; owed?: number; new?: number; post?: { id: number; words: { platform: string; text: string }[] }; doubt?: { id: number; words: string; answer: string; said?: string } };

/** An agent that follows, and all it was ever told. */
class Agent {
  lines: Line[] = [];
  error = "";
  child: ChildProcess;
  private rest = "";
  constructor(window: Window, ...more: string[]) {
    const [program, ...args] = mktgCommand(["cmo", "listen", "--follow", "--as", "codex", ...more]);
    this.child = spawn(program!, args, { cwd: window.folder, env: window["env"], stdio: ["ignore", "pipe", "pipe"] });
    this.child.stdout!.setEncoding("utf8").on("data", (text: string) => {
      const lines = (this.rest + text).split("\n");
      this.rest = lines.pop()!;
      for (const line of lines) this.lines.push(JSON.parse(line) as Line);
    });
    this.child.stderr!.setEncoding("utf8").on("data", (text: string) => { this.error += text; });
  }
  /** What it was told of the person, without where it stands. */
  get heard(): Line[] { return this.lines.filter((l) => l.kind !== "listening" && l.kind !== "studio" && l.kind !== "over"); }
  /** Killed in the middle. What it had printed by then its reader has. */
  async kill(): Promise<void> {
    if (this.child.exitCode !== null || this.child.signalCode !== null) return;
    const gone = new Promise((done) => this.child.once("close", done));
    this.child.kill("SIGKILL");
    await gone;
  }
}

let window: Window;
let agents: Agent[] = [];
afterEach(async () => { for (const one of agents) await one.kill(); agents = []; await window.stop(); });
function follows(...more: string[]): Agent { const one = new Agent(window, ...more); agents.push(one); return one; }
async function open(): Promise<void> {
  window = await Window.open({ sample: true });
  await window.agent("POST", "/api/cmo/take", { agent: "codex", app: "Codex" });
}
const state = async (): Promise<string | undefined> => (await window.agent<CmoNow>("GET", "/api/cmo")).cmo?.state;
const talk = async (limit = 100): Promise<Talk> => window.agent("GET", `/api/talk?limit=${limit}`);
/** What the agent types in a terminal beside its open line. */
function does(...args: string[]): string {
  const [program, ...words] = mktgCommand(args);
  const { status, stdout, stderr } = spawnSync(program!, words, { cwd: window.folder, env: window["env"], encoding: "utf8" });
  if (status !== 0) throw new Error(`${args.join(" ")}: ${stdout}${stderr}`);
  return stdout;
}
const SAY = "Tell your CMO something";
async function say(text: string): Promise<void> {
  await window.type(text);
  await window.key("Enter");
}

test("who listens is known by the open line, and each word of the person wakes it", async () => {
  await open();
  await window.go("/");
  const agent = follows();
  await window.when("it is here", async () => (await state()) === "listening");
  await window.says("Listening for your next word");
  await window.press("field", SAY);
  const from = performance.now();
  await say("Where are we?");
  await window.when("it hears", async () => agent.heard.length === 1);
  console.log(`      from Enter to the agent's line: ${(performance.now() - from).toFixed(0)} ms`);
  expect(agent.heard[0]).toMatchObject({ kind: "message", text: "Where are we?" });
  await window.when("it is at work", async () => (await state()) === "working");
  // An answer stands there at once, also while the person types.
  await window.type("And one more th");
  does("studio", "do", "talk.answer", "--as", "codex", "--json", JSON.stringify({ to: agent.heard[0]!.id, text: "Two posts wait for you." }));
  await window.find("group", "Two posts wait for you.");
  expect((await window.find("field", SAY)).value).toBe("And one more th");
  await window.when("it listens again", async () => (await state()) === "listening");
  await agent.kill();
  await window.says("Not here. Your words wait");
  expect(await state()).toBe("quiet");
}, 40_000);

test("a second window of the same agent takes the line, and the first one stops and says why", async () => {
  await open();
  const first = follows();
  await window.when("it is here", async () => (await state()) === "listening");
  follows();
  await window.when("the first one ended", async () => first.child.exitCode !== null);
  expect(first.child.exitCode).toBe(2);
  expect(JSON.stringify(first.lines) + first.error).toContain("Another window of codex is listening now");
  expect(await state()).toBe("listening");
}, 30_000);

test("a yes, a change by hand and feedback come with the post they are about", async () => {
  await open();
  const agent = follows();
  await window.when("it is here", async () => (await state()) === "listening");
  await window.go("/");
  await window.button(/^Approve/);
  await window.when("it hears of the yes", async () => agent.heard.length > 0);
  expect(agent.heard[0]).toMatchObject({ kind: "yes", post: { status: "scheduled" } });
  expect(agent.heard[0]!.post!.words.length).toBeGreaterThan(0);
}, 30_000);

test("what the agent is not sure of is a quiet note at the post, and one press answers it", async () => {
  await open();
  const agent = follows();
  await window.when("it is here", async () => (await state()) === "listening");
  const { id } = await window.readyPost("Winter menu");
  does("cmo", "doubt", "Winter menu", "--post", String(id), "--why", "The menu could be called something else by now.", "--as", "codex");
  await window.go(`/posts/${id}`);
  const note = await window.find("group", "Not sure about Winter menu");
  await window.says("The menu could be called something else by now.");
  // An agent cannot say it for them.
  const [{ id: doubt }] = (await window.agent<{ doubts: { id: number }[] }>("GET", "/api/doubts")).doubts;
  const { status } = spawnSync(mktgCommand([])[0]!, [...mktgCommand([]).slice(1), "studio", "do", "doubt.answer", "--as", "codex", "--json", JSON.stringify({ id: doubt, answer: "right" })], { cwd: window.folder, env: window["env"] });
  expect(status).not.toBe(0);
  expect((await window.agent<{ doubts: unknown[] }>("GET", "/api/doubts")).doubts).toHaveLength(1);
  await window.button("Wrong", note);
  await window.none("group", "Not sure about Winter menu");
  await window.when("it hears the press", async () => agent.heard.some((l) => l.kind === "doubt"));
  expect(agent.heard.find((l) => l.kind === "doubt")!.doubt).toMatchObject({ id: doubt, words: "Winter menu", answer: "wrong" });
  // Their own words, by keyboard.
  does("cmo", "doubt", "Winter menu", "--post", String(id), "--why", "Is it the menu for December?", "--as", "codex");
  const again = await window.find("group", "Not sure about Winter menu");
  await window.button("Say more", again);
  await window.type("It is the January menu");
  await window.key("Enter");
  await window.none("group", "Not sure about Winter menu");
  await window.when("it hears the words", async () => agent.heard.filter((l) => l.kind === "doubt").length === 2);
  expect(agent.heard.findLast((l) => l.kind === "doubt")!.doubt).toMatchObject({ answer: "said", said: "It is the January menu" });
  expect((await window.agent<{ doubts: unknown[] }>("GET", "/api/doubts")).doubts).toHaveLength(0);
}, 40_000);

/** Everything is killed so often in the whole of it. */
const MANY = Number(process.env.LOOP_MESSAGES ?? 1_000);
test(`${MANY} messages while the agent and the window with its Studio are killed and started again: each heard once, in order`, async () => {
  await open();
  await window.go("/");
  await window.press("field", SAY);
  let agent = follows();
  const [heard, sent]: [Line[], string[]] = [[], []];
  let [windows, killed, again, unsent] = [0, 0, 0, 0];
  let slowest = 0;
  const kept = join(process.env.E2E_FOLDER!, "home", "Library", "Application Support", "Marketing Studio");
  const onDisk = (): string => (existsSync(kept) ? readdirSync(kept).filter((f) => f.startsWith("unsent-")).map((f) => readFileSync(join(kept, f), "utf8")).join("\n") : "");
  let seed = 7;
  const pick = (below: number): number => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return Math.floor((seed / 2_147_483_648) * below); };
  /** Its reader keeps the last number. Half of the time the agent asks from there on, half of the time it leaves that to mktg. */
  const take = (one: Agent): void => {
    const last = heard.at(-1)?.n ?? 0;
    for (const line of one.heard) {
      if (line.n <= last) { expect(line.again).toBe(true); again += 1; } else heard.push(line);
    }
  };
  /** It answers what it has read, as fifty at most wait for an answer. */
  const answered = new Set<number>();
  const answer = async (): Promise<void> => {
    const ids = new Set([...heard, ...agent.heard].map((l) => l.id!));
    for (const id of ids) if (!answered.has(id)) {
      await window.agent("POST", "/api/actions/talk.answer", { agent: "codex", to: id, text: "Heard." });
      answered.add(id);
    }
  };
  while (sent.length < MANY) {
    const text = `Message ${sent.length + 1}`;
    await window.type(text);
    const isKilled = pick(40) === 0;
    if (isKilled) {
      const from = performance.now();
      await window.when("the words are on the disk", async () => onDisk().includes(text));
      slowest = Math.max(slowest, performance.now() - from);
      // The key goes in, and nobody waits for what comes of it.
      window["child"]!.stdin!.write(`${JSON.stringify({ ask: "events", events: [[7, 0, 13, 0]] })}\n`);
      await Bun.sleep(pick(90));
      await window.kill();
      window["waiting"].length = 0;
      windows += 1;
      await window.run();
      await window.go("/");
      const talkNow = await talk();
      const isThere = talkNow.lines.some((l) => l.text === text);
      if (!isThere) unsent += 1;
      try {
        await window.when(isThere ? "the field is empty" : `the field holds "${text}"`, async () => (await window.find("field", SAY)).value === (isThere ? "" : text));
      } catch (err) {
        const files = existsSync(kept) ? readdirSync(kept) : [];
        const tail = talkNow.lines.slice(-5).map((l) => ({ id: l.id, who: l.who, text: l.text, at: l.at }));
        const field = await window.find("field", SAY).catch(() => null);
        console.error(`[loop debug] text=${JSON.stringify(text)} isThere=${isThere} keptFiles=${JSON.stringify(files)} onDisk=${JSON.stringify(onDisk())} field=${JSON.stringify(field?.value)} tail=${JSON.stringify(tail)}`);
        throw err;
      }
      await window.press("field", SAY);
      if (!isThere) await window.key("Enter");
    } else await window.key("Enter");
    sent.push(text);
    if (sent.length % 10 === 0) await answer();
    if (pick(25) === 0) {
      await agent.kill();
      take(agent);
      killed += 1;
      agent = pick(2) === 0 ? follows("--since", String(heard.at(-1)?.n ?? 0)) : follows();
    }
  }
  const end = Date.now() + 30_000;
  while (Date.now() < end && !agent.heard.some((l) => l.text === `Message ${MANY}`)) await Bun.sleep(50);
  await Bun.sleep(300);
  await agent.kill();
  take(agent);
  console.log(`      ${heard.length} heard of ${sent.length}, ${windows} windows and ${killed} agents killed, ${again} lines came again and said so, ${unsent} messages stood in the field after a crash, words were on the disk within ${slowest.toFixed(0)} ms`);
  expect(heard.map((l) => l.text!)).toEqual(sent);
  expect(windows).toBeGreaterThan(MANY / 100);
}, 580_000);
