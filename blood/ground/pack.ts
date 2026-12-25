// Writes a pack as `ground/pack.blood` reads it: a line `=== name` before each file, and a new line after it.
import { readFileSync, writeFileSync } from "node:fs";

type Files = readonly (readonly [name: string, text: string])[];
export function packed(files: Files): string {
  for (const [name, text] of files) if (`\n${text}`.includes("\n=== ")) throw new Error(`${name} has a line that begins with "=== "`);
  return files.map(([name, text]) => `=== ${name}\n${text}\n`).join("");
}

/** With `--check` nothing is written: exit 1 says that the pack is old. `again`: what makes it. */
export function pack(path: string, files: Files, again: string): void {
  const made = packed(files);
  if (!process.argv.includes("--check")) writeFileSync(path, made);
  else if (readFileSync(path, "utf8") !== made) {
    console.error(`${path} is old. Run: ${again}`);
    process.exit(1);
  }
}
