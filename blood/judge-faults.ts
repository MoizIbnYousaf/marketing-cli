// Loaded before each file that the judge runs. A test marked `test.failing` holds a
// fault of today's program. `bun test` calls it passed while the fault is there, also
// for a program that does nothing. Here it is a test like any other, with the mark in
// its name, so that it can say who does it right.

import { test } from "bun:test";
import { FAULT } from "./judge-read";

type Test = typeof test;
const each = (table: never) => {
  const every = test.each(table) as unknown as Test;
  return (name: string, ...rest: [never]) => every(name + FAULT, ...rest);
};
const failing = Object.assign((name: string, ...rest: [never]) => test(name + FAULT, ...rest), { each });
Object.defineProperty(test, "failing", { value: failing });
