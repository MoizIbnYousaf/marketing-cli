// mktg media: Video delivery, loudness, privacy-sampling, and craft QA via ffprobe/ffmpeg
import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { err, ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, ioError, notFound } from "../core/errors";

import { measureLoudnorm, probeMedia, runChecks } from "../core/media-inspection";
import { encodeDelivery } from "../core/media-encode";

const DEFAULT_MAX_MIB = 50;
const audioCheck = { name: "--require-audio", type: "boolean", required: false, description: "Require a track with finite loudness and peak measurements" } as const;
const soundFlags = [
  { name: "--audio-file", type: "string", required: false, description: "Replace all original audio with a synced local effects or voice track" },
  { name: "--mute", type: "boolean", required: false, description: "Remove all audio from the output" },
] as const;


export const schema: CommandSchema = {
  name: "media",
  description: "Inspect, validate, encode, loudness-normalize, and sample video assets with ffprobe/ffmpeg",
  flags: [
    audioCheck, ...soundFlags,
    { name: "--platform", type: "string", required: false, default: "both", description: "Target platform preset: x | linkedin | vertical | both" },
    { name: "--check-audio", type: "boolean", required: false, description: "Measure ebur128 integrated LUFS and true peak during check" },
    { name: "--preset", type: "string", required: false, default: "x", description: "Encode preset: x | linkedin | vertical | master" },
    { name: "--fps", type: "string", required: false, description: "Target frame rate: 30 | 60" },
    { name: "--crf", type: "string", required: false, description: "x264 CRF quality (default 20)" },
    { name: "--max-mib", type: "string", required: false, description: "Maximum output size in MiB (default 50)" },
    { name: "--two-pass", type: "boolean", required: false, description: "Force two-pass bitrate targeting" },
    { name: "--tonemap", type: "boolean", required: false, description: "Convert HDR sources to SDR using zscale and tonemap" },
    { name: "--loudnorm", type: "boolean", required: false, description: "Apply loudness normalization during encode" },
    { name: "--preview-sec", type: "string", required: false, description: "Render only the first N seconds as a quick check" },
  ],
  positional: { name: "subcommand", description: "probe | check | encode | loudnorm | sample | readability", required: true },
  subcommands: [
    { name: "probe", description: "Run ffprobe and report video/audio streams, HDR flags, bitDepth, rotation, subtitles, and faststart", flags: [], output: { bytes: "number", faststart: "boolean|null", video: "object|null", audio: "object|null" }, examples: [{ args: "mktg media probe clip.mp4 --json", description: "Probe video" }] },
    { name: "check", description: "Validate upload cap, H.264 yuv420p, even dims, fps <= 60, faststart, bt709, HDR mismatch, and optional ebur128", flags: [audioCheck, { name: "--platform", type: "string", required: false, description: "x | linkedin | vertical | both" }, { name: "--check-audio", type: "boolean", required: false, description: "Check loudness" }], output: { ok: "boolean", checks: "Array" }, examples: [{ args: "mktg media check clip.mp4 --platform x --json", description: "Check video" }] },
    { name: "encode", description: "Encode delivery MP4 (up to 1080p/60fps libx264 High yuv420p bt709 +faststart <= 50 MiB)", flags: [...soundFlags, { name: "--preset", type: "string", required: false, description: "x | linkedin | vertical | master" }, { name: "--dry-run", type: "boolean", required: false, description: "Print ffmpeg command without running" }], output: { verified: "boolean", out: "string", bytes: "number" }, examples: [{ args: "mktg media encode raw.mov out.mp4 --preset x --fps 60 --json", description: "Encode social MP4" }] },
    { name: "loudnorm", description: "Two-pass ffmpeg loudnorm (-14 LUFS, -1.0 dBTP, linear=true, -c:v copy)", flags: [{ name: "--target-lufs", type: "string", required: false, description: "Target LUFS (default -14)" }, { name: "--true-peak", type: "string", required: false, description: "True peak dBTP (default -1.0)" }], output: { before: "object", after: "object" }, examples: [{ args: "mktg media loudnorm in.mp4 out.mp4 --json", description: "Normalize audio loudness" }] },
    { name: "sample", description: "Extract evenly spaced frames, privacy-sheet.png (tile=4x3), and 390px mobile-sheet.png", flags: [{ name: "--out", type: "string", required: false, description: "Output directory" }, { name: "--count", type: "string", required: false, description: "Sample count (default 12)" }, { name: "--cuts", type: "boolean", required: false, description: "Also sample scene-change frames" }], output: { verificationScope: "string", privacySheet: "string", mobileSheet: "string" }, examples: [{ args: "mktg media sample clip.mp4 --out .mktg/samples --json", description: "Generate privacy contact sheets" }] },
    { name: "readability", description: "Muted-mobile hygiene report: silent check, cropdetect borders/letterboxing, pacing summary", flags: [{ name: "--mobile-width", type: "string", required: false, description: "Target mobile width (default 390)" }], output: { hasAudio: "boolean", cropDetect: "object", manualVisualCheckRequired: "boolean" }, examples: [{ args: "mktg media readability clip.mp4 --json", description: "Check muted-mobile readability" }] },
  ],
  output: { ok: "boolean" },
  examples: [
    { args: "mktg media probe clip.mp4 --json", description: "Inspect video metadata" },
    { args: "mktg media check clip.mp4 --platform both --json", description: "Verify X/LinkedIn upload specs" },
  ],
  vocabulary: ["media probe", "media check", "media encode", "loudnorm", "sample", "readability", "ffprobe", "ffmpeg", "faststart", "yuv420p", "bt709"],
};

function parseMediaArgs(args: readonly string[]) {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  const boolFlags = new Set(["--mute", "--require-audio", "--check-audio", "--two-pass", "--tonemap", "--loudnorm", "--cuts", "--dry-run", "--json"]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (!a.startsWith("--")) { positional.push(a); continue; }
    const eq = a.indexOf("=");
    if (eq !== -1) { flags.set(a.slice(0, eq), a.slice(eq + 1)); continue; }
    if (boolFlags.has(a) || !args[i + 1] || args[i + 1]!.startsWith("--")) {
      flags.set(a, true);
    } else {
      flags.set(a, args[++i]!);
    }
  }
  return { flags, positional };
}

const getStr = (m: Map<string, string | true>, k: string): string | undefined => {
  const v = m.get(k);
  return typeof v === "string" ? v : undefined;
};

export const handler: CommandHandler = async (args: readonly string[], gFlags: GlobalFlags): Promise<CommandResult> => {
  const { flags, positional } = parseMediaArgs(args);
  const sub = positional[0];
  const target = positional[1];
  const dryRun = gFlags.dryRun || flags.get("--dry-run") === true;

  if (!sub || !["probe", "check", "encode", "loudnorm", "sample", "readability"].includes(sub)) {
    return invalidArgs("Usage: mktg media <probe|check|encode|loudnorm|sample|readability> <file> [args] [--json]");
  }
  if (!target) {
    return invalidArgs(`Missing file path for 'mktg media ${sub}'`, [`Usage: mktg media ${sub} <file> --json`]);
  }
  const fullPath = target.startsWith("/") ? resolve(target) : resolve(gFlags.cwd, target);
  if (!(await Bun.file(fullPath).exists())) return notFound(`media file: ${target}`);

  if (sub !== "encode" && (flags.has("--audio-file") || flags.has("--mute"))) return invalidArgs("Audio replacement and mute are encode options.");
  if (flags.has("--require-audio") && sub !== "check") return invalidArgs("--require-audio is a check option.");
  for (const key of ["--check-audio","--require-audio","--mute","--two-pass","--tonemap","--loudnorm","--cuts"]) {
    if (flags.has(key) && flags.get(key)!==true) return invalidArgs(key+" is a switch and takes no value.");
  }
  for (const key of ["--platform","--max-mib","--crf","--fps","--preview-sec","--mobile-width","--count","--target-lufs","--true-peak","--out"]) {
    if (flags.get(key)===true || flags.get(key)==="") return invalidArgs("Supply a value for " + key);
  }
  if (sub === "probe") {
    try {
      return ok(await probeMedia(fullPath));
    } catch (e) {
      return ioError(fullPath, e instanceof Error ? e.message : String(e));
    }
  }

  if (sub === "check") {
    const platform = getStr(flags, "--platform") ?? "both";
    if (!["x", "linkedin", "both", "vertical", "master"].includes(platform)) return invalidArgs("Unknown media platform.");
    const checkAudio = flags.get("--check-audio") === true;
    const maxMib = Number(getStr(flags, "--max-mib") ?? DEFAULT_MAX_MIB);
    if (!Number.isFinite(maxMib) || maxMib <= 0) return invalidArgs("Use a positive --max-mib.");
    try {
      const report = await probeMedia(fullPath);
      return ok(runChecks(report, platform, maxMib * 1024 * 1024, checkAudio, flags.has("--require-audio")));
    } catch (e) {
      return ioError(fullPath, e instanceof Error ? e.message : String(e));
    }
  }

  if (sub === "encode") return encodeDelivery(fullPath, positional[2], flags, gFlags.cwd, dryRun);

  if (sub === "loudnorm") {
    const outArg = positional[2];
    if (!outArg) return invalidArgs("Usage: mktg media loudnorm <in> <out> [--target-lufs -14] [--true-peak -1.0] [--dry-run] --json");
    const outPath = outArg.startsWith("/") ? resolve(outArg) : resolve(gFlags.cwd, outArg);
    if (outPath === fullPath) return invalidArgs("Refusing to overwrite input file");
    const targetLufs = Number(getStr(flags, "--target-lufs") ?? -14);
    const truePeak = Number(getStr(flags, "--true-peak") ?? -1.0);
    const lra = Number(getStr(flags, "--lra") ?? 11);

    if (dryRun) {
      return ok({
        dryRun: true,
        targetLufs,
        truePeak,
        lra,
        pass1: ["ffmpeg", "-hide_banner", "-i", fullPath, "-af", `loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=${lra}:print_format=json`, "-f", "null", "-"],
        pass2Template: ["ffmpeg", "-y", "-i", fullPath, "-c:v", "copy", "-af", `loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=${lra}:linear=true:...`, "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-movflags", "+faststart", outPath],
      });
    }

    const before = measureLoudnorm(fullPath, targetLufs, truePeak, lra);
    if (!before) return err("FFMPEG_ERROR", "Pass 1 loudnorm measurement failed (does the input have an audio stream?)", ["Verify audio track with: mktg media probe"], 1);
    const filter = [
      `loudnorm=I=${targetLufs}`,
      `TP=${truePeak}`,
      `LRA=${lra}`,
      `measured_I=${before.input_i}`,
      `measured_TP=${before.input_tp}`,
      `measured_LRA=${before.input_lra}`,
      `measured_thresh=${before.input_thresh}`,
      `offset=${before.target_offset}`,
      "linear=true",
      "print_format=json",
    ].join(":");

    const proc = spawnSync(
      "ffmpeg",
      ["-y", "-i", fullPath, "-c:v", "copy", "-af", filter, "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-movflags", "+faststart", outPath],
      { encoding: "utf-8", timeout: 180_000 },
    );
    if (proc.status !== 0) {
      return err("FFMPEG_ERROR", `Pass 2 loudnorm failed: ${(proc.stderr || "").slice(-300)}`, ["Verify audio stream"], 1);
    }
    const after = measureLoudnorm(outPath, targetLufs, truePeak, lra);
    return ok({ out: outPath, targetLufs, truePeak, before, after });
  }

  if (sub === "sample") {
    const outArg = getStr(flags, "--out") ?? ".mktg/media-samples";
    const outDir = outArg.startsWith("/") ? resolve(outArg) : resolve(gFlags.cwd, outArg);
    const count = Math.max(1, Math.min(24, Number(getStr(flags, "--count") ?? 12)));
    const mobileWidth = Math.max(240, Math.min(1080, Number(getStr(flags, "--mobile-width") ?? 390)));
    const cuts = flags.get("--cuts") === true;
    if (!Number.isInteger(count) || !Number.isInteger(mobileWidth)) return invalidArgs("Use whole numbers for --count and --mobile-width.");

    let probe;
    try { probe = await probeMedia(fullPath); } catch (e) { return ioError(fullPath, e instanceof Error ? e.message : String(e)); }
    const duration = Math.max(0.5, probe.durationSec ?? 1);
    const fpsExpr = `fps=${(count / duration).toFixed(4)}`;

    if (dryRun) {
      return ok({ dryRun: true, outDir, count, mobileWidth, cuts, verificationScope: "sampled-frames-only" });
    }

    await mkdir(outDir, { recursive: true });
    const privacySheet = join(outDir, "privacy-sheet.png");
    const mobileSheet = join(outDir, "mobile-sheet.png");

    // Extract individual evenly spaced frames
    const extraction=spawnSync("ffmpeg", ["-y", "-i", fullPath, "-vf", fpsExpr, "-frames:v", String(count), join(outDir, "frame-%02d.png")], { encoding: "utf-8", timeout: 60_000 });
    if (extraction.status!==0) return err("FFMPEG_ERROR", "Frame extraction failed.", ["Check the video stream and the output directory."],4);
    // Build tiled privacy sheet
    const rows = Math.ceil(count / 4);
    const p1 = spawnSync("ffmpeg", ["-y", "-i", fullPath, "-vf", `${fpsExpr},scale=480:-1,tile=4x${rows}`, "-frames:v", "1", privacySheet], { encoding: "utf-8", timeout: 60_000 });
    if (p1.status !== 0) {
      return err("FFMPEG_ERROR", `Failed to generate privacy-sheet.png: ${(p1.stderr || "").slice(-250)}`, [], 1);
    }
    // Build mobile-width sheet
    const p2 = spawnSync("ffmpeg", ["-y", "-i", fullPath, "-vf", `${fpsExpr},scale=${mobileWidth}:-1,tile=2x${Math.ceil(count / 2)}`, "-frames:v", "1", mobileSheet], { encoding: "utf-8", timeout: 60_000 });
    if (p2.status !== 0) {
      return err("FFMPEG_ERROR", `Failed to generate mobile-sheet.png: ${(p2.stderr || "").slice(-250)}`, [], 1);
    }

    let cutFrames = 0;
    if (cuts) {
      const cutProc = spawnSync("ffmpeg", ["-y", "-i", fullPath, "-vf", "select='gt(scene,0.3)'", "-vsync", "vfr", join(outDir, "cut-%02d.png")], { encoding: "utf-8", timeout: 60_000 });
      if (cutProc.status !== 0) return err("FFMPEG_ERROR","Scene detection failed.",["Check the video file and FFmpeg build."],4);
      {
        const { readdir } = await import("node:fs/promises");
        cutFrames = (await readdir(outDir)).filter((f) => f.startsWith("cut-") && f.endsWith(".png")).length;
      }
    }

    return ok({
      verificationScope: "sampled-frames-only",
      outDir,
      count,
      mobileWidth,
      privacySheet,
      mobileSheet,
      cutFrames,
      note: "Sampled frames only; does not replace full-speed playback review.",
    });
  }

  if (sub === "readability") {
    const mobileWidth = Math.max(240, Math.min(1080, Number(getStr(flags, "--mobile-width") ?? 390)));
    let probe;
    try { probe = await probeMedia(fullPath); } catch (e) { return ioError(fullPath, e instanceof Error ? e.message : String(e)); }

    const cropProc = spawnSync("ffmpeg", ["-hide_banner", "-i", fullPath, "-vf", "cropdetect=24:16:0", "-f", "null", "-"], { encoding: "utf-8", timeout: 60_000 });
    if (cropProc.status !== 0 || !probe.video) return err("FFMPEG_ERROR","Readability analysis requires a decodable video stream.",["Check the video file and cropdetect support."],4);
    const cropMatches = Array.from((cropProc.stderr || "").matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g));
    let letterboxDetected = false;
    let lastCrop: { w: number; h: number; x: number; y: number } | null = null;
    if (cropMatches.length > 0 && probe.video) {
      const last = cropMatches[cropMatches.length - 1]!;
      lastCrop = { w: Number(last[1]), h: Number(last[2]), x: Number(last[3]), y: Number(last[4]) };
      if (lastCrop.w < probe.video.width * 0.94 || lastCrop.h < probe.video.height * 0.94) {
        letterboxDetected = true;
      }
    }

    const warnings: string[] = [];
    if (!probe.hasAudio) warnings.push("Silent clip: confirm visual text/action cues carry the full message when muted.");
    if (letterboxDetected) warnings.push(`Border/letterbox padding detected (crop=${lastCrop?.w}x${lastCrop?.h} vs ${probe.video?.width}x${probe.video?.height}); keep footage full-frame.`);

    return ok({
      hasAudio: probe.hasAudio,
      durationSec: probe.durationSec,
      mobileWidth,
      cropDetect: { letterboxDetected, detectedCrop: lastCrop, sourceWidth: probe.video?.width ?? null, sourceHeight: probe.video?.height ?? null },
      warnings,
      manualVisualCheckRequired: true,
    });
  }

  return invalidArgs("Usage: mktg media <probe|check|encode|loudnorm|sample|readability> <file> [args] [--json]");
};
