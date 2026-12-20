// mktg media: Video delivery, loudness, privacy-sampling, and craft QA via ffprobe/ffmpeg
import { spawnSync } from "node:child_process";
import { mkdir, open, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { err, ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, ioError, notFound } from "../core/errors";

const DEFAULT_MAX_MIB = 50;
const MIN_1080P_KBPS = 600;

type PresetName = "x" | "linkedin" | "vertical" | "master";

export const schema: CommandSchema = {
  name: "media",
  description: "Inspect, validate, encode, loudness-normalize, and sample video assets with ffprobe/ffmpeg",
  flags: [
    { name: "--platform", type: "string", required: false, default: "both", description: "Target platform preset: x | linkedin | vertical | both" },
    { name: "--check-audio", type: "boolean", required: false, description: "Measure ebur128 integrated LUFS and true peak during check" },
    { name: "--preset", type: "string", required: false, default: "x", description: "Encode preset: x | linkedin | vertical | master" },
    { name: "--fps", type: "string", required: false, description: "Target frame rate: 30 | 60" },
    { name: "--crf", type: "string", required: false, description: "x264 CRF quality (default 20)" },
    { name: "--max-mib", type: "string", required: false, description: "Maximum output size in MiB (default 50)" },
    { name: "--two-pass", type: "boolean", required: false, description: "Force two-pass bitrate targeting" },
    { name: "--tonemap", type: "boolean", required: false, description: "Allow encoding HDR sources by acknowledging tone-mapping" },
    { name: "--loudnorm", type: "boolean", required: false, description: "Apply loudness normalization during encode" },
    { name: "--preview-sec", type: "string", required: false, description: "Render only the first N seconds as a quick check" },
  ],
  positional: { name: "subcommand", description: "probe | check | encode | loudnorm | sample | readability", required: true },
  subcommands: [
    { name: "probe", description: "Run ffprobe and report video/audio streams, HDR flags, bitDepth, rotation, subtitles, and faststart", flags: [], output: { bytes: "number", faststart: "boolean|null", video: "object|null", audio: "object|null" }, examples: [{ args: "mktg media probe clip.mp4 --json", description: "Probe video" }] },
    { name: "check", description: "Validate upload cap, H.264 yuv420p, even dims, fps <= 60, faststart, bt709, HDR mismatch, and optional ebur128", flags: [{ name: "--platform", type: "string", required: false, description: "x | linkedin | vertical | both" }, { name: "--check-audio", type: "boolean", required: false, description: "Check loudness" }], output: { ok: "boolean", checks: "Array" }, examples: [{ args: "mktg media check clip.mp4 --platform x --json", description: "Check video" }] },
    { name: "encode", description: "Encode delivery MP4 (1080p/60fps libx264 High@4.1 yuv420p bt709 +faststart <= 50 MiB)", flags: [{ name: "--preset", type: "string", required: false, description: "x | linkedin | vertical | master" }, { name: "--dry-run", type: "boolean", required: false, description: "Print ffmpeg command without running" }], output: { verified: "boolean", out: "string", bytes: "number" }, examples: [{ args: "mktg media encode raw.mov out.mp4 --preset x --fps 60 --json", description: "Encode social MP4" }] },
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

async function detectFaststart(filePath: string): Promise<boolean | null> {
  const fh = await open(filePath, "r");
  try {
    const info = await fh.stat();
    const readLen = Math.min(info.size, 256 * 1024);
    const buf = Buffer.alloc(readLen);
    await fh.read(buf, 0, readLen, 0);
    let offset = 0;
    while (offset + 8 <= readLen) {
      const size = buf.readUInt32BE(offset);
      const boxType = buf.toString("ascii", offset + 4, offset + 8);
      if (boxType === "moov") return true;
      if (boxType === "mdat") return false;
      if (size < 8) break;
      offset += size;
    }
    return null;
  } finally {
    await fh.close();
  }
}

function parseFps(rate?: string): number | null {
  if (!rate) return null;
  const [n, d] = rate.split("/").map(Number);
  if (!n || !d) return Number.isFinite(Number(rate)) ? Number(rate) : null;
  return Math.round((n / d) * 100) / 100;
}

function isHdrTransfer(trc: string | null): boolean {
  if (!trc) return false;
  return /arib-std-b67|smpte2084/i.test(trc);
}

async function probeMedia(filePath: string) {
  const resolved = resolve(filePath);
  const info = await stat(resolved);
  const proc = spawnSync(
    "ffprobe",
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", resolved],
    { encoding: "utf-8", timeout: 15_000 },
  );
  if (proc.error) throw new Error(`ffprobe failed: ${proc.error.message}`);
  if (proc.status !== 0) throw new Error(`ffprobe exited ${proc.status}: ${(proc.stderr || "").trim()}`);
  const parsed = JSON.parse(proc.stdout) as {
    format?: { format_name?: string; duration?: string };
    streams?: Array<Record<string, unknown>>;
  };
  const streams = parsed.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  const hasEmbeddedSubtitles = streams.some((s) => s.codec_type === "subtitle");
  const faststart = await detectFaststart(resolved);

  const colorTransfer = typeof video?.color_transfer === "string" ? video.color_transfer : null;
  const sideData = Array.isArray(video?.side_data_list) ? (video!.side_data_list as Array<Record<string, unknown>>) : [];
  const rotationEntry = sideData.find((d) => d.rotation !== undefined);
  const tags = video?.tags as Record<string, unknown> | undefined;
  const rotation = rotationEntry?.rotation !== undefined ? Number(rotationEntry.rotation) : tags?.rotate !== undefined ? Number(tags.rotate) : 0;

  return {
    file: resolved,
    bytes: info.size,
    sizeMiB: Math.round((info.size / (1024 * 1024)) * 100) / 100,
    container: parsed.format?.format_name ?? null,
    durationSec: parsed.format?.duration ? Math.round(Number(parsed.format.duration) * 100) / 100 : null,
    faststart,
    hasAudio: Boolean(audio),
    hasEmbeddedSubtitles,
    isHdr: isHdrTransfer(colorTransfer),
    video: video
      ? {
          codec: String(video.codec_name ?? ""),
          width: Number(video.width ?? 0),
          height: Number(video.height ?? 0),
          pixFmt: String(video.pix_fmt ?? ""),
          fps: parseFps(typeof video.r_frame_rate === "string" ? video.r_frame_rate : undefined),
          colorSpace: typeof video.color_space === "string" ? video.color_space : null,
          colorPrimaries: typeof video.color_primaries === "string" ? video.color_primaries : null,
          colorTransfer,
          bitDepth: video.bits_per_raw_sample ? Number(video.bits_per_raw_sample) : null,
          rotation,
          durationSec: video.duration ? Math.round(Number(video.duration) * 100) / 100 : null,
        }
      : null,
    audio: audio
      ? {
          codec: String(audio.codec_name ?? ""),
          sampleRate: audio.sample_rate ? Number(audio.sample_rate) : null,
          channels: audio.channels ? Number(audio.channels) : null,
          bitrate: audio.bit_rate ? Number(audio.bit_rate) : null,
          durationSec: audio.duration ? Math.round(Number(audio.duration) * 100) / 100 : null,
        }
      : null,
  };
}

function measureLoudnorm(filePath: string, targetLufs = -14, truePeak = -1.0, lra = 11): Record<string, string> | null {
  const proc = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", filePath, "-af", `loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=${lra}:print_format=json`, "-f", "null", "-"],
    { encoding: "utf-8", timeout: 120_000 },
  );
  if (proc.status !== 0 && !proc.stderr) return null;
  const match = (proc.stderr || "").match(/\{\s*"input_i"[\s\S]*?\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as Record<string, string>;
  } catch {
    return null;
  }
}

function runChecks(probe: Awaited<ReturnType<typeof probeMedia>>, platform: string, maxBytes: number, checkAudio: boolean) {
  const checks: Array<{ name: string; pass: boolean; detail: string; severity: "error" | "warn" }> = [];
  checks.push({ name: "size-limit", pass: probe.bytes <= maxBytes, detail: `${probe.sizeMiB} MiB (limit ${Math.round((maxBytes / (1024 * 1024)) * 100) / 100} MiB)`, severity: "error" });
  checks.push({ name: "h264-codec", pass: probe.video?.codec === "h264", detail: probe.video ? `codec=${probe.video.codec}` : "no video stream", severity: "error" });
  checks.push({ name: "pix-fmt-yuv420p", pass: probe.video?.pixFmt === "yuv420p", detail: probe.video ? `pix_fmt=${probe.video.pixFmt}` : "no video stream", severity: "error" });
  checks.push({ name: "mp4-faststart", pass: probe.faststart === true, detail: probe.faststart === true ? "moov before mdat" : probe.faststart === false ? "moov after mdat (re-encode with -movflags +faststart)" : "unknown atom layout", severity: "error" });
  checks.push({
    name: "even-dimensions",
    pass: Boolean(probe.video && probe.video.width % 2 === 0 && probe.video.height % 2 === 0),
    detail: probe.video ? `${probe.video.width}x${probe.video.height}` : "no video stream",
    severity: "error",
  });
  checks.push({
    name: "fps-limit",
    pass: probe.video?.fps !== null && probe.video?.fps !== undefined && probe.video.fps <= 60.05,
    detail: `fps=${probe.video?.fps ?? "unknown"} (max 60)`,
    severity: "warn",
  });
  checks.push({
    name: "bt709-color-tags",
    pass: probe.video?.colorSpace === "bt709" && probe.video?.colorPrimaries === "bt709",
    detail: `color_space=${probe.video?.colorSpace ?? "unset"}, color_primaries=${probe.video?.colorPrimaries ?? "unset"}`,
    severity: "warn",
  });
  if (probe.isHdr) {
    checks.push({
      name: "hdr-mismatch",
      pass: false,
      detail: `HDR transfer (${probe.video?.colorTransfer}) detected; use --tonemap before tagging bt709`,
      severity: "warn",
    });
  }
  if (probe.video?.durationSec && probe.audio?.durationSec) {
    const skew = Math.abs(probe.video.durationSec - probe.audio.durationSec);
    checks.push({
      name: "av-duration-skew",
      pass: skew <= 0.15,
      detail: `skew=${skew.toFixed(2)}s (warn > 0.15s)`,
      severity: "warn",
    });
  }
  checks.push({
    name: "audio-track",
    pass: probe.hasAudio,
    detail: probe.hasAudio ? "audio stream present" : "silent clip (confirm captions cover the message)",
    severity: "warn",
  });
  if (checkAudio && probe.hasAudio) {
    const loud = measureLoudnorm(probe.file);
    if (loud) {
      const lufs = Number(loud.input_i);
      const tp = Number(loud.input_tp);
      checks.push({
        name: "loudness-ebur128",
        pass: Number.isFinite(lufs) && lufs >= -18 && lufs <= -11 && Number.isFinite(tp) && tp <= -0.5,
        detail: `I=${loud.input_i} LUFS, TP=${loud.input_tp} dBTP (target -14 LUFS / -1.0 dBTP)`,
        severity: "warn",
      });
    }
  }
  const errors = checks.filter((c) => c.severity === "error" && !c.pass);
  const warnings = checks.filter((c) => c.severity === "warn" && !c.pass);
  return { platform, ok: errors.length === 0, errorCount: errors.length, warningCount: warnings.length, probe, checks };
}

function parseMediaArgs(args: readonly string[]) {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  const boolFlags = new Set(["--check-audio", "--two-pass", "--tonemap", "--loudnorm", "--cuts", "--dry-run", "--json"]);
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

  if (sub === "probe") {
    try {
      return ok(await probeMedia(fullPath));
    } catch (e) {
      return ioError(fullPath, e instanceof Error ? e.message : String(e));
    }
  }

  if (sub === "check") {
    const platform = getStr(flags, "--platform") ?? "both";
    const checkAudio = flags.get("--check-audio") === true;
    const maxMib = Number(getStr(flags, "--max-mib") ?? DEFAULT_MAX_MIB);
    try {
      const report = await probeMedia(fullPath);
      return ok(runChecks(report, platform, maxMib * 1024 * 1024, checkAudio));
    } catch (e) {
      return ioError(fullPath, e instanceof Error ? e.message : String(e));
    }
  }

  if (sub === "encode") {
    const outArg = positional[2];
    if (!outArg) return invalidArgs("Usage: mktg media encode <in> <out> [--preset x|linkedin|vertical|master] [--fps 30|60] [--dry-run] --json");
    const outPath = outArg.startsWith("/") ? resolve(outArg) : resolve(gFlags.cwd, outArg);
    if (outPath === fullPath) return invalidArgs("Refusing to overwrite input file; choose a distinct <out> path");

    const preset = (getStr(flags, "--preset") ?? "x") as PresetName;
    if (!["x", "linkedin", "vertical", "master"].includes(preset)) {
      return invalidArgs(`Invalid --preset '${preset}'. Valid: x, linkedin, vertical, master`);
    }
    const fps = Number(getStr(flags, "--fps") ?? (preset === "master" ? 0 : 60));
    const crf = Number(getStr(flags, "--crf") ?? (preset === "master" ? 18 : 20));
    const maxMib = Number(getStr(flags, "--max-mib") ?? DEFAULT_MAX_MIB);
    const maxBytes = maxMib * 1024 * 1024;
    const previewSec = getStr(flags, "--preview-sec");
    const tonemap = flags.get("--tonemap") === true;
    const forceTwoPass = flags.get("--two-pass") === true;
    const applyLoudnorm = flags.get("--loudnorm") === true;

    let srcProbe;
    try { srcProbe = await probeMedia(fullPath); } catch (e) { return ioError(fullPath, e instanceof Error ? e.message : String(e)); }

    if (srcProbe.isHdr && !tonemap) {
      return err("HDR_TONEMAP_REQUIRED", `Source has HDR transfer (${srcProbe.video?.colorTransfer}); pass --tonemap to avoid mis-tagging HDR pixels as bt709`, [`mktg media encode ${target} ${outArg} --tonemap`], 2);
    }

    const scaleFilter = preset === "vertical"
      ? "scale='min(1080,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:flags=lanczos,pad=ceil(iw/2)*2:ceil(ih/2)*2"
      : preset === "master"
        ? "pad=ceil(iw/2)*2:ceil(ih/2)*2"
        : "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:flags=lanczos,pad=ceil(iw/2)*2:ceil(ih/2)*2";
    const vfParts = [scaleFilter];
    if (fps > 0) vfParts.push(`fps=${fps}`);
    vfParts.push("format=yuv420p");
    const vf = vfParts.join(",");

    const durSec = previewSec ? Math.min(Number(previewSec), srcProbe.durationSec ?? Number(previewSec)) : (srcProbe.durationSec ?? 0);
    const audioKbps = preset === "master" ? 192 : 128;
    const useTwoPass = forceTwoPass && durSec > 0;
    let videoKbps: number | null = null;
    if (useTwoPass) {
      videoKbps = Math.floor(((maxBytes * 0.95 * 8) / durSec) / 1000) - audioKbps;
      if (videoKbps < MIN_1080P_KBPS && preset !== "master") {
        return err("FFMPEG_ERROR", `Computed video bitrate (${videoKbps} kbps) is below safe 1080p floor (${MIN_1080P_KBPS} kbps) for ${maxMib} MiB cap`, ["Trim duration or increase --max-mib"], 2);
      }
    }

    const commonArgs = [
      "-y",
      ...(previewSec ? ["-t", String(previewSec)] : []),
      "-i", fullPath,
      "-vf", vf,
      "-c:v", "libx264",
      "-profile:v", "high",
      "-level:v", "4.1",
      "-preset", "fast",
      ...(useTwoPass && videoKbps ? ["-b:v", `${videoKbps}k`] : ["-crf", String(crf), "-maxrate", "8000k", "-bufsize", "16000k"]),
      "-colorspace", "bt709",
      "-color_primaries", "bt709",
      "-color_trc", "bt709",
      ...(srcProbe.hasAudio ? ["-c:a", "aac", "-b:a", `${audioKbps}k`, "-ar", "48000", "-ac", "2", ...(applyLoudnorm ? ["-af", "loudnorm=I=-14:TP=-1.0:LRA=11"] : [])] : ["-an"]),
      "-movflags", "+faststart",
      outPath,
    ];

    if (dryRun) {
      return ok({ dryRun: true, preset, command: ["ffmpeg", ...commonArgs], out: outPath, twoPass: useTwoPass, videoKbps });
    }

    const proc = spawnSync("ffmpeg", commonArgs, { encoding: "utf-8", timeout: 300_000 });
    if (proc.status !== 0) {
      return err("FFMPEG_ERROR", `ffmpeg encode failed (exit ${proc.status}): ${(proc.stderr || "").slice(-300)}`, ["Check ffmpeg flags and input file"], 1);
    }

    const outProbe = await probeMedia(outPath);
    const checkResult = runChecks(outProbe, preset, maxBytes, false);
    return ok({
      preset,
      out: outPath,
      bytes: outProbe.bytes,
      sizeMiB: outProbe.sizeMiB,
      ratio: srcProbe.bytes > 0 ? Math.round((outProbe.bytes / srcProbe.bytes) * 100) / 100 : null,
      verified: checkResult.ok,
      checks: checkResult.checks,
      probe: outProbe,
    });
  }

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
    spawnSync("ffmpeg", ["-y", "-i", fullPath, "-vf", fpsExpr, "-frames:v", String(count), join(outDir, "frame-%02d.png")], { encoding: "utf-8", timeout: 60_000 });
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
      if (cutProc.status === 0) {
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
