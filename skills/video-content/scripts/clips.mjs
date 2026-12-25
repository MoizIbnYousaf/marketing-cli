#!/usr/bin/env node
// Cuts short clips out of a long recording. The passages are named by their words, and the times
// come from the transcript, so nobody has to guess one. See references/clips-from-a-recording.md.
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
/** With less than this between two words there is no pause to cut in. */
const PAUSE = 0.15;
/** How many words are compared at each end of a finished clip. */
const ENDS = 4;
const CAPTION = 42;

const stop = (message) => { console.error(message); process.exit(2); };
const time = (seconds) => { const all = Math.round(seconds * 100); return `${Math.floor(all / 6000)}:${String(Math.floor((all % 6000) / 100)).padStart(2, "0")}.${String(all % 100).padStart(2, "0")}`; };
const plain = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const plainWords = (text) => text.split(/\s+/).map(plain).filter(Boolean);
const said = (words) => words.map((word) => word.text).join(" ");

const run = (command, args) => {
  const done = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28, shell: process.platform === "win32" && command === "mktg" });
  if (done.error) stop(`${command} did not start: ${done.error.message}`);
  return done;
};
const ffmpeg = (args) => { const done = run("ffmpeg", ["-v", "error", "-y", ...args]); if (done.status !== 0) stop(`ffmpeg: ${done.stderr}`); };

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

const planOf = (clip, words) => {
  if (!/^[\w-]+$/.test(clip.name ?? "")) stop(`"${clip.name}" cannot be a file name. Use letters, numbers and hyphens.`);
  const spoken = words.map((word) => plain(word.text));
  const starts = places(spoken, clip.from ?? "", 0);
  if (starts.length !== 1) stop(`${clip.name}: "${clip.from}" is said ${starts.length} times${starts.length ? ` (${starts.map((i) => time(words[i].start)).join(", ")}). Give more words` : ". Copy the words from the transcript"}.`);
  const first = starts[0], ends = places(spoken, clip.to ?? "", first);
  if (ends.length === 0) stop(`${clip.name}: "${clip.to}" is not said after "${clip.from}". Copy the words from the transcript.`);
  const last = ends[0] + plainWords(clip.to).length - 1;
  const before = words[first].start - (words[first - 1]?.end ?? 0), after = (words[last + 1]?.start ?? Infinity) - words[last].end;
  const start = words[first].start - Math.min(AIR, Math.max(0, before) / 2), end = words[last].end + Math.min(AIR, Math.max(0, after) / 2);
  return {
    ...clip, start, end, words: words.slice(first, last + 1),
    next: words.slice(last + 1).filter((word) => word.start < end + 10),
    look: [
      ...(first > 0 && before < PAUSE ? [`no pause before "${words[first].text}", which follows "${words[first - 1].text}"`] : []),
      ...(after < PAUSE ? [`no pause after "${words[last].text}", which is followed by "${words[last + 1].text}"`] : []),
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
