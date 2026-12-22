// tests/unit/studio-packages.test.ts
//
// An npm install of marketing-cli does not bring Studio's packages, so the
// launcher adds them. Real folders and a real `bun install`; the package it
// installs is on disk, so nothing is downloaded.

import { afterAll, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { installPackages, missingPackages } from "../../lib/studio-packages.ts"

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const write = (path: string, json: unknown): void => {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, JSON.stringify(json))
}

/** marketing-cli/studio as npm leaves it: no packages. */
const installed = (studio: Record<string, unknown>): { root: string; studio: string } => {
  const root = mkdtempSync(join(tmpdir(), "mktg-studio-packages-"))
  dirs.push(root)
  write(join(root, "package.json"), { name: "marketing-cli", version: "1.0.0" })
  write(join(root, "studio/package.json"), { name: "studio", version: "1.0.0", ...studio })
  return { root, studio: join(root, "studio") }
}

describe("missingPackages", () => {
  test("names what is not there, and finds what is in studio or above it", () => {
    const { root, studio } = installed({ dependencies: { "@scope/a": "1", b: "1", c: "1" }, devDependencies: { d: "1" } })
    expect(missingPackages(studio)).toEqual(["@scope/a", "b", "c"])
    write(join(studio, "node_modules/@scope/a/package.json"), {})
    write(join(root, "node_modules/b/package.json"), {})
    expect(missingPackages(studio)).toEqual(["c"])
  })

  test("this checkout has everything Studio runs on", () => {
    expect(missingPackages(join(import.meta.dir, "../.."))).toEqual([])
  })
})

describe("installPackages", () => {
  test("adds what is missing and leaves developer packages out", async () => {
    const { studio } = installed({ dependencies: { a: "file:./local/a" }, devDependencies: { d: "file:./local/d" } })
    for (const name of ["a", "d"]) write(join(studio, "local", name, "package.json"), { name, version: "1.0.0" })
    expect(await installPackages(studio)).toEqual({ ok: true })
    expect(missingPackages(studio)).toEqual([])
    expect(existsSync(join(studio, "node_modules/d"))).toBe(false)
  })

  test("says why when a package cannot be installed", async () => {
    const { studio } = installed({ dependencies: { a: "file:./not-here" } })
    const result = await installPackages(studio)
    expect(result.ok).toBe(false)
    expect(result.ok ? "" : result.why).toContain("a")
  })
})

test("the dashboard needs TypeScript to start, so it is not developer-only", () => {
  const { dependencies } = JSON.parse(readFileSync(join(import.meta.dir, "../../package.json"), "utf8"))
  expect(Object.keys(dependencies)).toEqual(expect.arrayContaining(["typescript", "@types/node", "@types/react"]))
})
