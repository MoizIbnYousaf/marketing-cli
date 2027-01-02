#!/usr/bin/env node
// skills/video-content/scripts/clips.mjs on a recording that is made here: tones for the words, and pauses of known
// length. The transcript lies as whisper does, and lets a word last until the next one begins.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

const SCRIPT = path.join(import.meta.dirname, "..", "skills", "video-content", "scripts", "clips.mjs");
const skip = spawnSync("ffmpeg", ["-version"]).status === 0 ? false : "ffmpeg is not installed";
/** What is said, for how long, and how long it is silent after it. */
const SAID = [
  ["We", 0.2, 0], ["asked", 0.4, 0], ["them.", 0.4, 0.8],
  ["Nobody", 0.5, 0], ["had", 0.2, 0], ["before.", 0.5, 0.6],
  ["Prices", 0.5, 0], ["were", 0.2, 0], ["fine.", 0.4, 0],
  ["Mondays", 0.5, 0], ["were", 0.2, 0], ["not.", 0.4, 0.5],
];
const RATE = 16000;
let folder;
/** Where each word really starts and ends. */
const real = {};

/** `hiss`: how loud the room is, as a share of the loudest. */
function record(name, hiss) {
  const all = [];
  const lines = [];
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * hiss;
  const add = (seconds, loud) => { for (let i = 0; i < seconds * RATE; i++) all.push(loud * Math.sin(all.length / 12) + noise()); };
  add(0.5, 0);
  for (const [word, lasts, silence] of SAID) {
    const start = all.length / RATE;
    add(lasts, 0.3);
    real[word] ??= { start, end: all.length / RATE };
    add(silence, 0);
    lines.push([start, all.length / RATE, word]);
  }
  const stamp = (s) => `${new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",")}`;
  fs.writeFileSync(path.join(folder, `${name}.srt`), lines.map(([a, b, word], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${word}\n`).join("\n"));
  const raw = Buffer.alloc(all.length * 2);
  all.forEach((v, i) => raw.writeInt16LE(Math.round(v * 32767), i * 2));
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "s16le", "-ar", String(RATE), "-ac", "1", "-i", "-", "-f", "lavfi", "-i", "color=size=64x36:rate=10",
    "-shortest", "-pix_fmt", "yuv420p", path.join(folder, `${name}.mp4`)], { input: raw });
  assert.equal(made.status, 0, String(made.stderr));
}

function clips(what, recording, from, to) {
  const file = path.join(folder, "cuts.json");
  fs.writeFileSync(file, JSON.stringify({ source: `${recording}.mp4`, words: `${recording}.srt`, clips: [{ name: "one", from, to }] }));
  const done = spawnSync(process.execPath, [SCRIPT, what, file], { encoding: "utf8" });
  const at = done.stdout.match(/^one {2}(\d+):([\d.]+) to (\d+):([\d.]+)/);
  return { status: done.status, text: done.stdout + done.stderr, start: at && at[1] * 60 + Number(at[2]), end: at && at[3] * 60 + Number(at[4]) };
}

before(() => {
  if (skip) return;
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "clips-"));
  record("quiet", 0);
  record("hall", 0.006);
});
after(() => folder && fs.rmSync(folder, { recursive: true }));

for (const recording of ["quiet", "hall"]) {
  test(`${recording}: both edges stand inside the pauses that are there`, { skip }, () => {
    const made = clips("plan", recording, "Nobody had", "had before.");
    assert.equal(made.status, 0, made.text);
    assert.ok(!made.text.includes("LOOK"), made.text);
    assert.ok(made.start > real["them."].end && made.start < real["Nobody"].start, made.text);
    assert.ok(made.end > real["before."].end && made.end < real["Prices"].start, made.text);
  });

  test(`${recording}: where nobody takes a breath, it says so`, { skip }, () => {
    const made = clips("plan", recording, "Prices were", "were fine.");
    assert.equal(made.status, 1, made.text);
    assert.match(made.text, /LOOK: no pause after "fine\."/);
    assert.ok(!made.text.includes("no pause before"), made.text);
  });
}

test("no caption stands longer than the clip lasts", { skip }, () => {
  const made = clips("cut", "quiet", "Nobody had", "had before.");
  assert.equal(made.status, 0, made.text);
  const end = fs.readFileSync(path.join(folder, "clips", "one.srt"), "utf8").match(/--> 00:00:([\d,]+)\n(?!.*-->)/s)[1].replace(",", ".");
  const planned = clips("plan", "quiet", "Nobody had", "had before.");
  assert.ok(Number(end) <= planned.end - planned.start + 0.02, `${end} seconds, in a clip of ${planned.end - planned.start}`);
});
