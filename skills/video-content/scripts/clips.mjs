#!/usr/bin/env node
// Cuts short clips out of a long recording. The passages are named by their words, the transcript says
// where about those are, and the sound says where the pause beside them is, so nobody has to guess a time.
// See references/clips-from-a-recording.md.
//
//   node scripts/clips.mjs plan  cuts.json           where each clip starts and ends, and what follows it
//   node scripts/clips.mjs cut   cuts.json [name]    writes clips/<name>.mp4, .srt and three pictures of it
//   node scripts/clips.mjs check cuts.json [name] [-- options for mktg transcribe]
//                                                    writes the finished clips down again and compares
//
// Exit 0 when all is well, 1 when something has to be looked at, 2 when the request cannot be carried out.
// Needs Node 18, ffmpeg, and mktg for `check`.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** Air before the first word and after the last, in seconds. Never more than half of the pause that is there. */
const AIR = 0.3;
/** A shorter silence is no pause to cut in: inside a word, before a "p" or a "t", it is silent for a moment too. */
const PAUSE = 0.15;
/** So far from where the transcript has the end of one word and the start of the next, a pause may end. */
const NEAR = 0.45;
/** So many seconds on both sides of an edge are listened to, a hundredth of a second at a time. */
const AROUND = 5, RATE = 8000, STEP = RATE / 100;
/** How many words are compared at each end of a finished clip. */
const ENDS = 4;
const CAPTION = 42;

const stop = (message) => { console.error(message); process.exit(2); };
const time = (seconds) => { const all = Math.round(seconds * 100); return `${Math.floor(all / 6000)}:${String(Math.floor((all % 6000) / 100)).padStart(2, "0")}.${String(all % 100).padStart(2, "0")}`; };
const plain = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const plainWords = (text) => text.split(/\s+/).map(plain).filter(Boolean);
const said = (words) => words.map((word) => word.text).join(" ");

const run = (command, args, encoding = "utf8") => {
  const done = spawnSync(command, args, { encoding, maxBuffer: 1 << 28, shell: process.platform === "win32" && command === "mktg" });
  if (done.error) stop(`${command} did not start: ${done.error.message}`);
  return done;
};
const ffmpeg = (args, encoding) => { const done = run("ffmpeg", ["-v", "error", "-y", ...args], encoding); if (done.status !== 0) stop(`ffmpeg: ${done.stderr}`); return done.stdout; };

const seconds = (stamp) => { const [h, m, s] = stamp.trim().replace(",", ".").split(":").map(Number); return h * 3600 + m * 60 + s; };
const readWords = (path) => {
  const words = readFileSync(path, "utf8").split(/\r?\n\s*\r?\n/).flatMap((block) => {
    const lines = block.trim().split(/\r?\n/), at = lines.findIndex((line) => line.includes("-->"));
    if (at < 0) return [];
    const [start, end] = lines[at].split("-->").map(seconds);
    return [{ start, end, text: lines.slice(at + 1).join(" ").trim() }];
  });
  if (words.filter((word) => /\s/.test(word.text)).length > words.length / 10) stop(`${path} holds sentences. Make it with: mktg transcribe <recording> --words`);
  return words;
};

/** Every place where these words are said, as the number of the first word. */
const places = (spoken, phrase, from) => {
  const wanted = plainWords(phrase), found = [];
  if (wanted.length === 0) return found;
  for (let i = from; i <= spoken.length - wanted.length; i++) if (wanted.every((word, n) => spoken[i + n] === word)) found.push(i);
  return found;
};

/** The pauses around this second, each with its start and end: where the sound falls far below the speech there. */
const pausesAround = (at) => {
  const from = Math.max(0, at - AROUND);
  const sound = ffmpeg(["-ss", from.toFixed(3), "-i", source, "-t", String(at - from + AROUND), "-map", "0:a:0", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"], "buffer");
  const levels = Array.from({ length: Math.floor(sound.length / 2 / STEP) }, (_, n) => {
    let sum = 0;
    for (let i = n * STEP; i < (n + 1) * STEP; i++) sum += (sound.readInt16LE(i * 2) / 32768) ** 2;
    return 10 * Math.log10(sum / STEP + 1e-9);
  });
  const sorted = [...levels].sort((a, b) => a - b), rank = (share) => sorted[Math.floor((sorted.length - 1) * share)];
  // In a noisy room a pause is not as quiet, but still no louder than the quietest moments.
  const speech = rank(0.98), quiet = Math.max(speech - 30, rank(0.05) + 6);
  if (!(quiet < speech - 12)) return [];
  const found = [];
  for (let i = 0, start = -1; i <= levels.length; i++) {
    if (levels[i] < quiet) { if (start < 0) start = i; continue; }
    if (start >= 0 && i - start >= PAUSE * 100) found.push({ start: from + start / 100, end: from + i / 100 });
    start = -1;
  }
  return found;
};

/**
 * The pause between two words, out of the sound. The transcript lets most words last until the next one begins, and can be
 * nearly half a second off, so its times only say which pause is meant.
 */
const pauseBetween = (left, right) => {
  const off = (pause) => Math.max(0, Math.min(left.end, right.start) - pause.end, pause.end - right.start);
  return pausesAround(right.start)
    // One that ends where the left word begins, or begins where the right word does, stands on the other side of that word.
    .filter((pause) => pause.end > left.start + 0.1 && pause.start < right.start - 0.1 && off(pause) <= NEAR)
    .sort((a, b) => off(a) - off(b))[0];
};
const air = (pause) => Math.min(AIR, (pause.end - pause.start) / 2);

const planOf = (clip, words) => {
  if (!/^[\w-]+$/.test(clip.name ?? "")) stop(`"${clip.name}" cannot be a file name. Use letters, numbers and hyphens.`);
  const spoken = words.map((word) => plain(word.text));
  const starts = places(spoken, clip.from ?? "", 0);
  if (starts.length !== 1) stop(`${clip.name}: "${clip.from}" is said ${starts.length} times${starts.length ? ` (${starts.map((i) => time(words[i].start)).join(", ")}). Give more words` : ". Copy the words from the transcript"}.`);
  const first = starts[0], ends = places(spoken, clip.to ?? "", first);
  if (ends.length === 0) stop(`${clip.name}: "${clip.to}" is not said after "${clip.from}". Copy the words from the transcript.`);
  const last = ends[0] + plainWords(clip.to).length - 1;
  const before = first > 0 ? pauseBetween(words[first - 1], words[first]) : undefined;
  const after = last + 1 < words.length ? pauseBetween(words[last], words[last + 1]) : undefined;
  const start = before ? before.end - air(before) : first > 0 ? words[first].start : Math.max(0, words[0].start - AIR);
  const end = after ? after.start + air(after) : last + 1 < words.length ? Math.min(words[last].end, words[last + 1].start) : words[last].end + AIR;
  const inside = (at) => Math.min(Math.max(at, start), end);
  return {
    ...clip, start, end, words: words.slice(first, last + 1).map((word) => ({ ...word, start: inside(word.start), end: inside(word.end) })),
    next: words.slice(last + 1).filter((word) => word.start < end + 10),
    look: [
      ...(first > 0 && !before ? [`no pause before "${words[first].text}", which follows "${words[first - 1].text}"`] : []),
      ...(last + 1 < words.length && !after ? [`no pause after "${words[last].text}", which is followed by "${words[last + 1].text}"`] : []),
    ],
  };
};

const srtTime = (at) => { const ms = Math.max(0, Math.round(at * 1000)); return `${new Date(ms).toISOString().slice(11, 19)},${String(ms % 1000).padStart(3, "0")}`; };
const captions = ({ words, start }) => {
  const lines = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last && !/[.!?…]["'”’)]*$/.test(last.text) && last.text.length + 1 + word.text.length <= CAPTION) { last.text += ` ${word.text}`; last.end = word.end; }
    else lines.push({ ...word });
  }
  return lines.map((line, i) => `${i + 1}\n${srtTime(line.start - start)} --> ${srtTime(line.end - start)}\n${line.text}\n`).join("\n");
};

const [what, file, ...rest] = process.argv.slice(2);
if (!["plan", "cut", "check"].includes(what) || !file) stop("Usage: node scripts/clips.mjs plan|cut|check cuts.json [name] [-- options for mktg transcribe]");
const split = rest.indexOf("--"), [only] = split < 0 ? rest : rest.slice(0, split), more = split < 0 ? [] : rest.slice(split + 1);
const folder = dirname(resolve(file));
const list = JSON.parse(readFileSync(file, "utf8"));
const source = resolve(folder, list.source ?? "");
if (!list.source || !existsSync(source)) stop(`The recording is missing: ${source}`);
const words = readWords(resolve(folder, list.words ?? ""));
const plans = list.clips.filter((clip) => only === undefined || clip.name === only).map((clip) => planOf(clip, words));
if (plans.length === 0) stop(`There is no clip "${only}" in ${file}.`);
let wrong = 0;

for (const plan of plans) {
  const out = join(folder, "clips", plan.name), length = plan.end - plan.start;
  if (what === "plan") {
    console.log(`${plan.name}  ${time(plan.start)} to ${time(plan.end)}, ${length.toFixed(1)} seconds\n  The clip:   ${said(plan.words)}\n  After it:   ${said(plan.next) || "(nothing within ten seconds)"}`);
    for (const line of plan.look) { wrong++; console.log(`  LOOK: ${line}. Take another edge, or listen to this one.`); }
  }
  if (what === "cut") {
    mkdirSync(join(folder, "clips"), { recursive: true });
    const upright = typeof plan.speaker === "number"
      ? ["-vf", `crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)':x='max(0,min(iw-ow,iw*${plan.speaker}-ow/2))',scale=1080:1920,setsar=1`] : [];
    // Decoded and made again: a copied stream can only start at a key frame, which is seconds away.
    ffmpeg(["-ss", plan.start.toFixed(3), "-i", source, "-t", length.toFixed(3), "-map", "0:v:0", "-map", "0:a:0", ...upright,
      "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", `${out}.mp4`]);
    writeFileSync(`${out}.srt`, captions(plan));
    ffmpeg([...[0.1, length / 2, length - 0.2].flatMap((at) => ["-ss", at.toFixed(2), "-i", `${out}.mp4`]),
      "-filter_complex", "[0:v]scale=-2:640[a];[1:v]scale=-2:640[b];[2:v]scale=-2:640[c];[a][b][c]hstack=3", "-frames:v", "1", `${out}.png`]);
    console.log(`${out}.mp4  ${length.toFixed(1)} seconds. Captions in the .srt beside it. Look at ${plan.name}.png: start, middle, end.`);
  }
  if (what === "check") {
    if (!existsSync(`${out}.mp4`)) stop(`${out}.mp4 is not there yet. Run: cut ${file}`);
    const done = run("mktg", ["--cwd", folder, "transcribe", `clips/${plan.name}.mp4`, "--words", "--output", "clips/check", "--confirm", "--json", ...more]);
    let heard;
    try { heard = JSON.parse(done.stdout); } catch { stop(`mktg transcribe: ${done.stderr || done.stdout}`); }
    if (heard.error) stop(`mktg transcribe: ${heard.error.message}`);
    const planned = plainWords(said(plan.words)), now = plainWords(heard.transcript);
    const same = (cut) => cut(planned).join(" ") === cut(now).join(" ");
    const begins = same((all) => all.slice(0, ENDS)), closes = same((all) => all.slice(-ENDS));
    if (!begins || !closes) wrong++;
    console.log(`${plan.name}  ${begins && closes ? "starts and ends as planned" : `LOOK: the ${begins ? "end" : closes ? "start" : "start and the end"} differs`}\n  Planned:  ${said(plan.words)}\n  In it:    ${heard.transcript}`);
  }
}
process.exit(wrong > 0 ? 1 : 0);
