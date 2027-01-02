'use strict';
// The person's yes, asked for as mktg does it (blood/core/send/gate.blood): all that would go out is shown first, a yes
// covers exactly that and is good for one go, and it is written down in marketing/yes.json before anything leaves.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const WITH_YES = '--yes-by "<their name>" --said "<their words>"';
const ABOUT = 'What you said yes to, newest first. mktg writes a line here before anything is sent, changed or paid for.';
const STARTED = 'It started, and has not said how it ended.';
const LONGEST = 600;
// The same rules as in blood/core/words/person.blood. scripts/skill-scripts.test.mjs holds the two together.
const NOT_A_PERSON = [
  '^(?:the |an? |your |my )?(?:ai |coding )?(?:agent|assistant|claude(?: code)?|codex|gemini|cursor|copilot|chatgpt|gpt[\\w. -]*|opencode|ai|bot|me|myself|cmo|reviewer)$',
  '^(?:the |an? |your |my |our )?(?:user|human|person|operator|customer|client|someone|somebody|anyone)$',
  '^mktg\\b|[\\w]-(?:agent|reviewer|assistant|bot|analyst)$|^auto\\b|\\b(?:assumed|implied|simulated)\\b',
  '^(?:not\\b.*|no|none|nobody|n\\/?a|pending|unknown|tbd|yes|approved|ok)$',
];

const hashed = (text) => createHash('sha256').update(text).digest('hex');
const flat = (text) => text.trim().replace(/\s+/g, ' ');
const seen = (text) => text.replace(/\p{Default_Ignorable_Code_Point}/gu, '');

class NeedsYes extends Error {
  constructor(message, needed) {
    super(message);
    const error = { code: 'NEEDS_YES', message, suggestions: needed ? [needed.command] : [] };
    this.answer = { error: needed ? { ...error, yes: needed } : error, exitCode: 2 };
  }
}
const stopped = (why) => new NeedsYes(`Nothing was sent. ${why}`);

/** Takes the yes out of what was typed, so that no command mistakes it for an option of its own. */
function take(argv) {
  const rest = [];
  let passed = null;
  for (let i = 0; i < argv.length; i++) {
    const given = /^--(yes-by|yes-to|said)(?:=([\s\S]*))?$/.exec(argv[i]);
    if (!given) { rest.push(argv[i]); continue; }
    passed ??= { by: '', said: '', to: '' };
    const next = argv[i + 1];
    const value = given[2] ?? (next !== undefined && !next.startsWith('--') ? argv[++i] : '');
    passed[{ 'yes-by': 'by', 'yes-to': 'to', said: 'said' }[given[1]]] = value;
  }
  return { rest, passed };
}

/** Why this is nobody's yes, or "". */
function faults({ by, said }) {
  const wrong = [];
  for (const [name, text, hint] of [['--yes-by', by, 'the name of the person who said yes'], ['--said', said, 'their own words']]) {
    const line = flat(text);
    const slot = /<(?!https?:)[a-z0-9][^<>]*>/i.exec(line);
    if (seen(text).trim() === '') wrong.push(`${name} is missing: ${hint}`);
    else if (line.length > LONGEST) wrong.push(`${name} is ${line.length} characters; keep it under ${LONGEST}`);
    else if (slot) wrong.push(`${name} still says ${slot[0]}, which is the example; write the real answer`);
    else if (/\p{Cc}/u.test(line)) wrong.push(`${name} holds a sign that nobody can see`);
    else if (!/[\p{L}\p{N}\p{Extended_Pictographic}\u2713]/u.test(seen(text))) wrong.push(`${name} says nothing: it needs at least a letter, a number or a picture`);
  }
  if (NOT_A_PERSON.some((rule) => new RegExp(rule, 'i').test(seen(flat(by)))))
    wrong.push('--yes-by must be the name of the person who said yes, not the agent. Show them and wait');
  return wrong.length ? `${wrong.join('; ')}.` : '';
}

/** Hashes of what leaves, so that no text stays behind. */
const marksOf = (leaves) => leaves.map(({ what, parts }) => ({
  what,
  cover: hashed(JSON.stringify(Object.entries(parts))),
  parts: Object.fromEntries(Object.entries(parts).map(([name, value]) => [name, hashed(value)])),
}));

function changedSince(before, now) {
  const out = [];
  for (const n of now) {
    const was = before.find((b) => b.what === n.what);
    if (!was) { out.push(`${n.what} is new`); continue; }
    for (const name of new Set([...Object.keys(was.parts ?? {}), ...Object.keys(n.parts)]))
      if (was.parts?.[name] !== n.parts[name]) out.push(`${n.what}: ${name}`);
  }
  for (const b of before) if (!now.some((n) => n.what === b.what)) out.push(`${b.what} is gone`);
  return out;
}

// --- The files

const recordOf = (root) => path.join(root, 'marketing', 'yes.json');
const shownOf = (root, subject) => path.join(root, '.mktg', 'yes', `${hashed(subject).slice(0, 16)}.json`);

// A link could lead to a record that belongs to somebody else.
function noLinks(root, file) {
  for (let at = file; at !== root; at = path.dirname(at))
    if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) throw stopped(`${at} is a link. Put the real file or folder there.`);
}
function readRecord(root) {
  const file = recordOf(root);
  const no = (why) => stopped(`${file} says what was agreed before, and cannot be read: ${why}. Fix it, or restore it from Git.`);
  if (!fs.existsSync(file)) return [];
  let all;
  try { all = JSON.parse(fs.readFileSync(file, 'utf8'))?.yes; } catch (e) { throw no(e.message); }
  if (!Array.isArray(all) || !all.every((g) => Array.isArray(g?.covers))) throw no('it is not in a shape this version can read');
  return all;
}
function put(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(part, file);
}
function readShown(file) {
  try { const marks = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(marks) ? marks : null; } catch { return null; }
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** One at a time at the record, with the same lock as mktg. */
function inTurn(root, work) {
  const lock = `${recordOf(root)}.lock`;
  noLinks(root, recordOf(root));
  const made = fs.mkdirSync(path.dirname(lock), { recursive: true });
  const until = Date.now() + 5000;
  for (;;) {
    try { fs.writeFileSync(lock, `${process.pid} typefully.js`, { flag: 'wx' }); break; } catch (e) {
      if (e.code !== 'EEXIST') throw stopped(`This folder cannot be written: ${e.message}.`);
      let pid = NaN;
      try { pid = Number.parseInt(fs.readFileSync(lock, 'utf8'), 10); } catch { continue; }
      if (pid > 0 && !alive(pid)) { fs.rmSync(lock, { force: true }); continue; }
      if (Date.now() > until) throw stopped(`Another run is writing ${recordOf(root)}.`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  try { return work(); } finally {
    fs.rmSync(lock, { force: true });
    if (made) try { fs.rmdirSync(path.dirname(lock)); } catch { /* something is in it now */ }
  }
}

// --- The question

const word = (text) => (/^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\\''")}'`);

/**
 * Answers once the person has said yes to all of it and that is on the disk. Every other way out is a NeedsYes.
 * `subject`: the same for the same thing asked again. `leaves`: [{ what, parts }]. `argv`: the command, without a yes.
 */
function granted({ root, skill, subject, say, about, leaves, argv, passed }) {
  if (!path.relative(skill, root).startsWith('..')) throw stopped('Run this from the folder of the project, so that the yes is written down there.');
  const marks = marksOf(leaves);
  const covers = marks.map((m) => m.cover);
  const shownFile = shownOf(root, subject);
  noLinks(root, shownFile);
  return inTurn(root, () => {
    const before = readRecord(root);
    const shown = readShown(shownFile);
    const changed = shown ? changedSince(shown, marks) : [];
    const yesses = before.filter((g) => g.covers.some((c) => covers.includes(c)));
    const used = yesses[0];
    // Of exactly this, and another one after each yes. Only the answer that shows all of it has the code, so nobody can
    // pass on a yes to something that was never shown, or run a refused command once more and get through.
    const code = hashed(JSON.stringify([root, subject, covers, yesses.length])).slice(0, 8);
    let why = 'This needs a yes from the person.';
    if (passed) {
      why = faults(passed);
      if (!why && passed.to !== code) {
        if (changed.length) why = `This is not what they were asked about any more. Changed: ${changed.join(', ')}.`;
        else if (used) why = `They said yes to this on ${used.when}, and a yes is good for one go. What came of it: ${String(used.outcome ?? '').replace(/\.$/, '')}.`;
        else if (!shown) why = 'They were not shown this yet, so there was nothing to say yes to.';
        else why = 'The code of what they said yes to is missing or an old one. Run error.yes.command as it stands.';
      }
      if (!why) {
        const given = { when: new Date().toISOString(), who: flat(passed.by), how: 'passed on by an agent', said: flat(passed.said), for: about, covers, outcome: STARTED };
        try { put(recordOf(root), { about: ABOUT, yes: [given, ...before] }); } catch (e) { throw stopped(`The yes could not be written down in ${recordOf(root)}: ${e.message}.`); }
        fs.rmSync(shownFile, { force: true });
        return { root, given };
      }
    }
    // Without what was shown the next yes cannot be held against it, so that has to be written too.
    try { put(shownFile, marks); } catch (e) { throw stopped(`What you show them could not be written down: ${e.message}.`); }
    const command = `${argv.map(word).join(' ')} ${WITH_YES} --yes-to ${code}`;
    throw new NeedsYes(
      `Nothing was sent. ${why} Show the person all of error.yes.leaves and ask: "${say}" When they say yes, pass it on with their name and their words.`,
      { say, leaves, changed, command, code },
    );
  });
}

/** What came of it, in the line that was written before. What was done stays done, also when this cannot be written. */
function came({ root, given }, outcome) {
  try {
    inTurn(root, () => {
      const same = (g) => g.when === given.when && JSON.stringify(g.covers) === JSON.stringify(given.covers);
      put(recordOf(root), { about: ABOUT, yes: readRecord(root).map((g) => (same(g) ? { ...g, outcome } : g)) });
    });
  } catch (e) {
    console.error(`The record of the yes does not say how it ended: ${e.message}`);
  }
}

module.exports = { NOT_A_PERSON, NeedsYes, came, faults, granted, take };
