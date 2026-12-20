// Tests for output.ts - formatting, field filtering, deterministic TTY and non-TTY handling, NO_COLOR

import { describe, test, expect } from "bun:test";
import { formatOutput, applyFieldsFilter, dim, bold, green, red, yellow } from "../src/core/output";
import { ok, err } from "../src/types";
import type { GlobalFlags } from "../src/types";

const jsonFlags: GlobalFlags = { json: true, dryRun: false, fields: [], cwd: "." };
const defaultFlags: GlobalFlags = { json: false, dryRun: false, fields: [], cwd: "." };

/** Temporarily override process.stdout.isTTY so tests behave identically in TTY and piped shells. */
const withIsTTY = <T>(value: boolean, fn: () => T): T => {
  const desc = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");
  Object.defineProperty(process.stdout, "isTTY", {
    value,
    configurable: true,
    writable: true,
  });
  try {
    return fn();
  } finally {
    if (desc) {
      Object.defineProperty(process.stdout, "isTTY", desc);
    } else {
      delete (process.stdout as { isTTY?: boolean }).isTTY;
    }
  }
};

/** Temporarily set or clear NO_COLOR. */
const withNoColor = <T>(value: string | undefined, fn: () => T): T => {
  const prev = process.env.NO_COLOR;
  if (value === undefined) delete process.env.NO_COLOR;
  else process.env.NO_COLOR = value;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.NO_COLOR;
    else process.env.NO_COLOR = prev;
  }
};

/** Mirror cli.ts: filter then format (single choke point for --fields). */
const formatWithFields = <T>(
  result: ReturnType<typeof ok<T>> | ReturnType<typeof err>,
  flags: GlobalFlags,
): string => formatOutput(applyFieldsFilter(result, flags.fields), flags);

describe("formatOutput (non-TTY / piped)", () => {
  test("formats success result as JSON when --json flag set", () => {
    withIsTTY(false, () => {
      const result = ok({ name: "test", count: 42 });
      const output = formatOutput(result, jsonFlags);
      const parsed = JSON.parse(output);
      expect(parsed.name).toBe("test");
      expect(parsed.count).toBe(42);
    });
  });

  test("formats error result as JSON", () => {
    withIsTTY(false, () => {
      const result = err("NOT_FOUND", "Skill not found", ["mktg list"]);
      const output = formatOutput(result, jsonFlags);
      const parsed = JSON.parse(output);
      expect(parsed.error.code).toBe("NOT_FOUND");
      expect(parsed.error.message).toBe("Skill not found");
      expect(parsed.error.suggestions).toContain("mktg list");
    });
  });

  test("auto-emits JSON for errors when piped even without --json", () => {
    withIsTTY(false, () => {
      const result = err("TEST", "test error", ["fix it"], 4);
      const output = formatOutput(result, defaultFlags);
      const parsed = JSON.parse(output);
      expect(parsed.error).toBeDefined();
      expect(parsed.exitCode).toBe(4);
    });
  });

  test("JSON error output includes exitCode", () => {
    withIsTTY(false, () => {
      const result = err("NOT_FOUND", "Skill not found", ["mktg list"], 1);
      const output = formatOutput(result, jsonFlags);
      const parsed = JSON.parse(output);
      expect(parsed.exitCode).toBe(1);
      expect(parsed.error.code).toBe("NOT_FOUND");
    });
  });

  test("applies --fields filter", () => {
    withIsTTY(false, () => {
      const result = ok({ name: "test", count: 42, extra: "data" });
      const fieldsFlags = { ...jsonFlags, fields: ["name", "count"] };
      const output = formatWithFields(result, fieldsFlags);
      const parsed = JSON.parse(output);
      expect(parsed.name).toBe("test");
      expect(parsed.count).toBe(42);
      expect(parsed.extra).toBeUndefined();
    });
  });

  test("fields filter returns UNKNOWN_FIELD error when any field is missing", () => {
    withIsTTY(false, () => {
      const result = ok({ name: "test" });
      const fieldsFlags = { ...jsonFlags, fields: ["name", "missing"] };
      const filtered = applyFieldsFilter(result, fieldsFlags.fields);
      expect(filtered.ok).toBe(false);
      if (filtered.ok) throw new Error("expected UNKNOWN_FIELD");
      expect(filtered.error.code).toBe("UNKNOWN_FIELD");
      expect(filtered.exitCode).toBe(2);
      const output = formatOutput(filtered, fieldsFlags);
      const parsed = JSON.parse(output);
      expect(parsed.error).toBeDefined();
      expect(parsed.error.code).toBe("UNKNOWN_FIELD");
      expect(parsed.error.message).toContain("missing");
      expect(Array.isArray(parsed.error.suggestions)).toBe(true);
      expect(parsed.error.suggestions[0]).toMatch(/Available fields/);
    });
  });

  test("rejects prototype-chain field paths without polluting Object.prototype", () => {
    const polluted = "mktgFieldsPolluted";
    const result = ok({ constructor: { prototype: { [polluted]: "owned" } } });

    const filtered = applyFieldsFilter(result, [`constructor.prototype.${polluted}`]);

    expect(filtered.ok).toBe(false);
    if (filtered.ok) throw new Error("expected unsafe field path to fail");
    expect(filtered.error.code).toBe("UNKNOWN_FIELD");
    expect((Object.prototype as Record<string, unknown>)[polluted]).toBeUndefined();
  });

  test("does not resolve inherited fields but preserves selectable own properties", () => {
    const inherited = applyFieldsFilter(ok({ name: "test" }), ["toString"]);
    expect(inherited.ok).toBe(false);

    const own = applyFieldsFilter(ok({ toString: "selectable" }), ["toString"]);
    expect(own.ok).toBe(true);
    if (!own.ok) throw new Error("expected own property to remain selectable");
    expect(own.data).toEqual({ toString: "selectable" });
  });

  test("--fields works on arrays of objects", () => {
    withIsTTY(false, () => {
      const result = ok([
        { name: "a", count: 1, extra: "x" },
        { name: "b", count: 2, extra: "y" },
      ]);
      const fieldsFlags = { ...jsonFlags, fields: ["name", "count"] };
      const output = formatWithFields(result, fieldsFlags);
      const parsed = JSON.parse(output);
      expect(parsed).toHaveLength(2);
      expect(parsed[0].name).toBe("a");
      expect(parsed[0].count).toBe(1);
      expect(parsed[0].extra).toBeUndefined();
      expect(parsed[1].name).toBe("b");
      expect(parsed[1].extra).toBeUndefined();
    });
  });
});

describe("formatOutput (TTY)", () => {
  test("formats string data directly in TTY mode", () => {
    withIsTTY(true, () => {
      const result = ok("Hello, world!");
      const output = formatOutput(result, defaultFlags);
      expect(output).toBe("Hello, world!");
    });
  });

  test("formats array data as newline-separated in TTY mode", () => {
    withIsTTY(true, () => {
      const result = ok(["line 1", "line 2", "line 3"]);
      const output = formatOutput(result, defaultFlags);
      expect(output).toBe("line 1\nline 2\nline 3");
    });
  });

  test("renders human-readable error text in TTY mode without --json", () => {
    withIsTTY(true, () => {
      const result = err("TEST", "test error", ["fix it"], 4);
      const output = formatOutput(result, defaultFlags);
      expect(output).toContain("Error [TEST]: test error");
      expect(output).toContain("fix it");
    });
  });

  test("uses display field and help footer in TTY mode", () => {
    withIsTTY(true, () => {
      withNoColor("1", () => {
        const result = ok({ name: "test" }, "Custom display text", ["mktg status --json"]);
        const output = formatOutput(result, defaultFlags);
        expect(output).toContain("Custom display text");
        expect(output).toContain("Next:");
        expect(output).toContain("mktg status --json");
      });
    });
  });

  test("--json still forces JSON output in TTY mode", () => {
    withIsTTY(true, () => {
      const result = err("TEST", "test error", ["fix it"], 4);
      const output = formatOutput(result, jsonFlags);
      const parsed = JSON.parse(output);
      expect(parsed.error.code).toBe("TEST");
    });
  });
});

describe("ANSI helpers & NO_COLOR", () => {
  test("strips ANSI codes when non-TTY", () => {
    withIsTTY(false, () => {
      withNoColor(undefined, () => {
        expect(dim("test")).toBe("test");
        expect(bold("test")).toBe("test");
        expect(green("test")).toBe("test");
        expect(red("test")).toBe("test");
        expect(yellow("test")).toBe("test");
      });
    });
  });

  test("emits ANSI codes in TTY mode when NO_COLOR is unset", () => {
    withIsTTY(true, () => {
      withNoColor(undefined, () => {
        expect(dim("test")).toBe("\x1b[2mtest\x1b[0m");
        expect(bold("test")).toBe("\x1b[1mtest\x1b[0m");
        expect(green("test")).toBe("\x1b[32mtest\x1b[0m");
        expect(red("test")).toBe("\x1b[31mtest\x1b[0m");
        expect(yellow("test")).toBe("\x1b[33mtest\x1b[0m");
      });
    });
  });

  test("strips ANSI codes in TTY mode when NO_COLOR=1", () => {
    withIsTTY(true, () => {
      withNoColor("1", () => {
        expect(dim("test")).toBe("test");
        expect(bold("test")).toBe("test");
        expect(green("test")).toBe("test");
        expect(red("test")).toBe("test");
        expect(yellow("test")).toBe("test");
      });
    });
  });

  test("ANSI helpers handle empty strings", () => {
    withIsTTY(false, () => {
      expect(dim("")).toBe("");
      expect(bold("")).toBe("");
      expect(green("")).toBe("");
    });
  });
});
