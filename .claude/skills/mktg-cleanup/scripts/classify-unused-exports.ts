#!/usr/bin/env bun
// Classify the "unused exports" a dead-code analyser reports by their real
// reference count, using the TypeScript language service.
//
//   bun classify-unused-exports.ts <checkout> <knip-output.txt> <result.json>
//
// For each symbol it prints one of:
//   dead                   no reference besides its own declaration and export lists
//   local-use              referenced, but only inside the file that declares it
//   re-export              the flagged name is a re-export (`export { X } from "./y"`
//                          or `export type { X }`) and X itself is in use. The
//                          references point at X, not at this line: usually nothing
//                          imports X through this file, so the re-export line may go,
//                          but X's declaration must stay
//   used-elsewhere         a declaration referenced from another file (seen when the
//                          analyser config does not treat that file as an entry or
//                          project file, for example tests left out on purpose)
//   no-source              the file is not in the TypeScript program; check by hand
//   declaration-not-found  the name was not found as a top-level declaration; check by hand
//
// "dead" is a lead, not a verdict. A symbol can still be reached by a string
// (a route path, a registry key), by an import-time side effect, or by docs
// that tell an agent to call it. Read the declaration before deleting.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const [checkoutArg, knipPath, outPath] = process.argv.slice(2);
if (!checkoutArg || !knipPath || !outPath) {
  console.error("usage: classify-unused-exports.ts <checkout> <knip-output.txt> <result.json>");
  process.exit(2);
}
const ROOT = resolve(checkoutArg);
const tsEntry = `${ROOT}/node_modules/typescript/lib/typescript.js`;
if (!existsSync(tsEntry)) {
  console.error(`typescript not found under ${ROOT}/node_modules; run 'bun install' in the checkout`);
  process.exit(2);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ts: any = (await import(tsEntry)).default;

const knip = readFileSync(knipPath, "utf8");
const section = (title: string): [string, string[]][] => {
  const start = knip.search(new RegExp(`^${title} \\(\\d+\\)$`, "m"));
  if (start < 0) return [];
  const rest = knip.slice(start).split("\n").slice(1);
  const rows: [string, string[]][] = [];
  for (const line of rest) {
    if (/^[A-Z][A-Za-z ]+ \(\d+\)$/.test(line)) break;
    const i = line.indexOf(": ");
    if (i < 0) continue;
    rows.push([line.slice(0, i), line.slice(i + 2).split(",").map((s) => s.trim()).filter(Boolean)]);
  }
  return rows;
};
const targets = [...section("Unused exports"), ...section("Unused exported types")];

const makeService = (tsconfigPath: string) => {
  const cfg = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
  const base = dirname(tsconfigPath);
  const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, base);
  // Tests and scripts sit outside the tsconfig "include"; add them so a
  // reference from a test file is visible.
  const extra = ts.sys.readDirectory(base, [".ts", ".tsx"], ["node_modules", ".next", ".next-*", "dist"], ["tests/**/*", "scripts/**/*"]);
  const files: string[] = Array.from(new Set([...parsed.fileNames, ...extra]));
  return ts.createLanguageService(
    {
      getScriptFileNames: () => files,
      getScriptVersion: () => "1",
      getScriptSnapshot: (f: string) => (existsSync(f) ? ts.ScriptSnapshot.fromString(readFileSync(f, "utf8")) : undefined),
      getCurrentDirectory: () => base,
      getCompilationSettings: () => parsed.options,
      getDefaultLibFileName: (o: unknown) => ts.getDefaultLibFilePath(o),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
    },
    ts.createDocumentRegistry(),
  );
};

const services = {
  root: makeService(`${ROOT}/tsconfig.json`),
  studio: existsSync(`${ROOT}/studio/tsconfig.json`) ? makeService(`${ROOT}/studio/tsconfig.json`) : null,
};

type Row = { file: string; name: string; kind: string; verdict: string; refs: string[] };
const out: Row[] = [];

for (const [rel, names] of targets) {
  const abs = resolve(ROOT, rel);
  const svc = rel.startsWith("studio/") && services.studio ? services.studio : services.root;
  const sf = svc.getProgram().getSourceFile(abs);
  for (const name of names) {
    if (!sf) { out.push({ file: rel, name, kind: "?", verdict: "no-source", refs: [] }); continue; }
    let pos = -1;
    let kind = "?";
    const take = (node: { getStart: (s: unknown) => number }, k: string) => { if (pos < 0) { pos = node.getStart(sf); kind = k; } };
    for (const st of sf.statements) {
      if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name?.text === name) take(st.name, "function");
      else if (ts.isInterfaceDeclaration(st) && st.name.text === name) take(st.name, "interface");
      else if (ts.isTypeAliasDeclaration(st) && st.name.text === name) take(st.name, "type");
      else if (ts.isEnumDeclaration(st) && st.name.text === name) take(st.name, "enum");
      else if (ts.isVariableStatement(st)) {
        for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name) take(d.name, "const");
      } else if (ts.isExportDeclaration(st) && st.exportClause && ts.isNamedExports(st.exportClause)) {
        for (const el of st.exportClause.elements) if (el.name.text === name) take(el.name, "re-export");
      }
    }
    if (pos < 0) { out.push({ file: rel, name, kind, verdict: "declaration-not-found", refs: [] }); continue; }
    const real: string[] = [];
    for (const group of svc.findReferences(abs, pos) ?? []) {
      for (const r of group.references) {
        if (r.isDefinition) continue;
        const rsf = svc.getProgram().getSourceFile(r.fileName);
        if (!rsf) continue;
        // A mention inside `export { X }` or `export default X` is not a use.
        let inExportList = false;
        for (let n = ts.getTokenAtPosition(rsf, r.textSpan.start); n; n = n.parent) {
          if (ts.isExportSpecifier(n) || ts.isExportAssignment(n)) { inExportList = true; break; }
          if (ts.isStatement(n)) break;
        }
        if (inExportList) continue;
        const lc = rsf.getLineAndCharacterOfPosition(r.textSpan.start);
        real.push(`${relative(ROOT, r.fileName)}:${lc.line + 1}`);
      }
    }
    const sameFile = real.filter((x) => x.startsWith(`${rel}:`));
    const verdict =
      real.length === 0 ? "dead"
      : kind === "re-export" ? "re-export"
      : sameFile.length === real.length ? "local-use"
      : "used-elsewhere";
    out.push({ file: rel, name, kind, verdict, refs: real.slice(0, 8) });
  }
}

writeFileSync(outPath, JSON.stringify(out, null, 1));
const counts: Record<string, number> = {};
for (const row of out) counts[row.verdict] = (counts[row.verdict] ?? 0) + 1;
console.log(JSON.stringify(counts));
for (const row of out.filter((r) => r.verdict === "dead")) console.log(`dead  ${row.file} :: ${row.name} [${row.kind}]`);
