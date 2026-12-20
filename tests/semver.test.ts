import { describe, test, expect } from "bun:test";
import { compareSemver, isNewerSemver, parseSemver } from "../src/core/semver";

describe("core/semver", () => {
  test("parseSemver handles v prefix and prerelease/build suffixes", () => {
    expect(parseSemver("v1.2.3")).toEqual([1, 2, 3]);
    expect(parseSemver("4.0.557-beta.1+build.4")).toEqual([4, 0, 557]);
    expect(parseSemver("bad-tag")).toEqual([]);
  });

  test("compareSemver orders numeric segments properly", () => {
    expect(compareSemver("0.8.0", "0.9.0")).toBeLessThan(0);
    expect(compareSemver("1.2.3", "1.10.0")).toBeLessThan(0);
    expect(compareSemver("4.0.557", "4.0.513")).toBeGreaterThan(0);
    expect(compareSemver("v2.26.4", "2.26.4")).toBe(0);
    expect(compareSemver("1.2.3-rc.1", "1.2.3")).toBe(0);
  });

  test("isNewerSemver returns strict comparison", () => {
    expect(isNewerSemver("0.9.0", "0.8.0")).toBe(true);
    expect(isNewerSemver("0.8.0", "0.8.0")).toBe(false);
    expect(isNewerSemver("0.7.9", "0.8.0")).toBe(false);
  });
});
