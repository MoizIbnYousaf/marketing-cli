// What `bun test` and Playwright say about a run, as one kind of list.

export interface Outcome { readonly name: string; readonly state: "pass" | "fail" | "skip"; readonly why: string }

/** Ends the name of a test that is marked `test.failing` (judge-faults.ts). */
export const FAULT = " (a fault of today's program)";

/** The first thing that was not as expected, on one line. */
export function difference(said: string): string {
  const lines = said.replaceAll(/\x1b\[[0-9;]*m/g, "").split("\n");
  const start = lines.findLastIndex((line) => /^\s*(\w*Error|error)\b.*:/.test(line));
  if (start < 0) return "";
  const error = lines.slice(start);
  const stack = error.findIndex((line) => /^\s+at /.test(line));
  const told = stack < 0 ? error : error.slice(0, stack);
  const after = (label: RegExp): string | undefined => told.map((line) => label.exec(line)?.[1]).find((text) => text !== undefined);
  const wanted = after(/^\s*Expected[^:]*: (.*)/) ?? after(/^-\s+(?!Expected)(.*)/);
  const got = after(/^\s*Received[^:]*: (.*)/) ?? after(/^\+\s+(?!Received)(.*)/);
  const where = after(/^\s*Locator: +(.*)/);
  const line = wanted === undefined && got === undefined ? told[0]!.trim() : `${where ? `${where}: ` : ""}expected ${wanted ?? "nothing"}, got ${got ?? "nothing"}`;
  return line.length > 200 ? `${line.slice(0, 197)}...` : line;
}

const NAMED: Readonly<Record<string, string>> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const plain = (text: string): string => text.replaceAll(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => NAMED[name]!).replaceAll(/&#(x?)([0-9a-fA-F]+);/g, (_, hex: string, code: string) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)));

/** Some tests have their port in their name, and it is another one in each run. */
const steady = (name: string): string => name.replaceAll(/(:\/\/[\w.-]+):\d+/g, "$1:PORT");

/** The names of all tests in each file, from a JUnit report of a run in which none of them ran. */
export function readNames(report: string): Map<string, string[]> {
  const names = new Map<string, string[]>();
  const inside: string[] = [];
  for (const [, end, kind, name] of report.matchAll(/<(\/?)(testsuite|testcase)\b(?:\s+name="([^"]*)")?/g)) {
    if (kind === "testsuite") end ? inside.pop() : inside.push(plain(name ?? ""));
    else if (!end) {
      const [file, ...groups] = inside;
      names.set(file!, [...(names.get(file!) ?? []), steady([...groups, plain(name ?? "")].join(" > "))]);
    }
  }
  return names;
}

/** From what `bun test` prints while it runs, so a run that was stopped halfway counts too. */
export function readRun(printed: string): Outcome[] {
  const outcomes: Outcome[] = [];
  let said: string[] = [];
  for (const line of printed.split("\n")) {
    const result = /^\((pass|fail|skip|todo)\) (.*?)(?: \[[\d.]+m?s\])?$/.exec(line);
    const late = /^\s+\^ (this test timed out.*)/.exec(line);
    if (late) outcomes.push({ ...outcomes.pop()!, why: late[1]! });
    else if (!result) said.push(line);
    else {
      const state = result[1] === "todo" ? "skip" : (result[1] as Outcome["state"]);
      outcomes.push({ name: steady(result[2]!), state, why: state === "fail" ? difference(said.join("\n")) : "" });
      said = [];
    }
  }
  // An error outside of a test: why the tests that never ran did not.
  const left = difference(said.join("\n"));
  return left ? [...outcomes, { name: "(unnamed)", state: "fail", why: left }] : outcomes;
}

interface Suite {
  readonly title: string;
  readonly suites?: readonly Suite[];
  readonly specs: readonly { readonly title: string; readonly tests: readonly { readonly expectedStatus: string; readonly status: string; readonly results: readonly { readonly error?: { readonly message?: string } }[] }[] }[];
}

/** From Playwright's JSON report. `--list` gives the same report without results. */
export function readScreens(report: string): (Outcome & { readonly file: string })[] {
  const { suites = [], errors = [] } = JSON.parse(report) as { suites?: readonly Suite[]; errors?: readonly { readonly message?: string }[] };
  const inside = (file: string, suite: Suite, groups: readonly string[]): (Outcome & { readonly file: string })[] => [
    ...suite.specs.map(({ title, tests }) => {
      const { expectedStatus, status, results } = tests[0]!;
      // One that was not reached is "skipped" too, but nobody expected that.
      const state = status === "expected" ? "pass" as const : expectedStatus === "skipped" ? "skip" as const : "fail" as const;
      return { file, name: [...groups, title].join(" > "), state, why: status === "skipped" ? "it was not reached" : difference(results[0]?.error?.message ?? "") };
    }),
    ...(suite.suites ?? []).flatMap((inner) => inside(file, inner, [...groups, inner.title])),
  ];
  return [...suites.flatMap((suite) => inside(suite.title, suite, [])), ...errors.map(({ message = "" }) => ({ file: "", name: "(unnamed)", state: "fail" as const, why: difference(message) }))];
}
