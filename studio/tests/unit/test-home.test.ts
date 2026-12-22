// tests/unit/test-home.test.ts: no Studio test may run against the real home
// folder. The server tests call `mktg init`, which installs skills into it.

import { expect, test } from "bun:test";
import { tmpdir } from "node:os";

test("the suite runs in a throwaway home folder", () => {
  expect(process.env.HOME).toStartWith(tmpdir());
  expect(process.env.HOME).not.toBe(process.env.MKTG_TEST_REAL_USER_HOME);
});
