import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { handler } from "../src/commands/media";
const ffmpeg = Bun.which("ffmpeg");
const ff = (...args: string[]) => execFileSync(ffmpeg!, ["-v", "error", "-nostdin", ...args]);
let cwd: string;
const run = (args: string[], dryRun = false) =>
  handler(args, { cwd, dryRun, fields: [], json: true, jsonInput: undefined });
const available = Boolean(ffmpeg && Bun.which("ffprobe"));

describe.skipIf(!available)("real video delivery", () => {
  beforeAll(async () => {
    cwd = await mkdtemp(join(tmpdir(), "mktg-mix-"));
    // Different source and replacement audio make an accidental mix measurable.
    ff(
      "-f",
      "lavfi",
      "-i",
      "testsrc2=s=320x180:r=30:d=1.5",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=180:duration=1.5",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      join(cwd, "source.mp4"),
    );
    ff("-f", "lavfi", "-i", "sine=frequency=1320:duration=1.5", join(cwd, "new.wav"));
    ff("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=1.5", join(cwd, "quiet.wav"));
    ff("-f", "lavfi", "-i", "sine=frequency=220:duration=0.7", join(cwd, "short.wav"));
  });
  afterAll(async () => {
    if (cwd) await rm(cwd, { recursive: true, force: true });
  });
  test("dry two-pass plan is inert and maps the replacement audio", async () => {
    const before = await readdir(cwd);
    const r = await run(
      ["encode", "source.mp4", "ready.mp4", "--two-pass", "--max-mib", "0.3", "--audio-file", "new.wav"],
      true,
    );
    if (!r.ok) throw Error(r.error.message);
    const pr = r.data as { commands: string[][]; audioMode: string };
    expect(pr.audioMode).toBe("replacement");
    expect(pr.commands).toHaveLength(2);
    expect(pr.commands[0]).toContain("-an");
    expect(pr.commands[1]).toContain("1:a:0");
    expect(pr.commands[1]).not.toContain("0:a:0");
    expect(await readdir(cwd)).toEqual(before);
  });
  test("both passes run and output contains the replacement frequency only", async () => {
    const r = await run([
      "encode",
      "source.mp4",
      "ready.mp4",
      "--two-pass",
      "--max-mib",
      "0.3",
      "--audio-file",
      "new.wav",
      "--fps",
      "60",
    ]);
    if (!r.ok) throw Error(r.error.message);
    expect(r.data).toMatchObject({
      verified: true,
      passes: 2,
      audioMode: "replacement",
      probe: {
        faststart: true,
        video: { fps: 60, colorPrimaries: "bt709", colorSpace: "bt709", colorTransfer: "bt709" },
        audio: { sampleRate: 48000, channels: 2 },
      },
    });
    const raw = ff("-i", join(cwd, "ready.mp4"), "-map", "0:a:0", "-ar", "8000", "-ac", "1", "-f", "s16le", "-");
    const magnitude = (hz: number) => {
      let a = 0,
        b = 0;
      for (let i = 1600; i < 9600; i++) {
        const phase = (2 * Math.PI * i * hz) / 8000,
          v = raw.readInt16LE(i * 2);
        a += Math.sin(phase) * v;
        b += Math.cos(phase) * v;
      }
      return Math.hypot(a, b);
    };
    expect(magnitude(1320)).toBeGreaterThan(100 * magnitude(180));
    expect((await readdir(cwd)).filter((x) => x.startsWith(".mktg-encode"))).toHaveLength(0);
  }, 20000);
  test("muting removes every audio stream and a required audio check catches it", async () => {
    const r = await run(["encode", "source.mp4", "mute.mp4", "--mute"]);
    if (!r.ok) throw Error(r.error.message);
    expect(r.data).toMatchObject({ audioMode: "none", probe: { hasAudio: false } });
    const check = await run(["check", "mute.mp4", "--require-audio"]);
    if (!check.ok) throw Error(check.error.message);
    expect(check.data).toMatchObject({ ok: false, errorCount: 1 });
  });
  test("silence, short audio and conflicting flags do not leave broken deliverables", async () => {
    for (const args of [
      ["--audio-file", "new.wav", "--mute"],
      ["--audio-file", "short.wav"],
      ["--audio-file", "quiet.wav"],
      ["--audio-file"],
      ["--crf", "NaN"],
      ["--preview-sec", "0"],
      ["--max-mib", "-1"],
      ["--fps", "45"],
    ]) {
      const r = await run(["encode", "source.mp4", "bad.mp4", ...args]);
      expect(r.ok).toBe(false);
    }
    expect(await readdir(cwd)).not.toContain("bad.mp4");
  });
  test("an existing file is preserved even when encoding succeeds", async () => {
    const existing = join(cwd, "keep.mp4");
    await writeFile(existing, "existing bytes");
    const r = await run(["encode", "source.mp4", "keep.mp4"]);
    expect(r.ok).toBe(false);
    expect(await readFile(existing, "utf8")).toBe("existing bytes");
  });
});
