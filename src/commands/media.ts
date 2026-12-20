// mktg media — Video delivery hygiene via ffprobe/ffmpeg (zero-dep validation)
import { spawnSync } from "node:child_process";
import { stat, open } from "node:fs/promises";
import { resolve } from "node:path";
import { ok, type CommandHandler, type CommandSchema, type CommandResult, type GlobalFlags } from "../types";
import { invalidArgs, notFound, ioError } from "../core/errors";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MiB

export const schema: CommandSchema = {
  name: "media",
  description: "Inspect and validate video assets with ffprobe/ffmpeg for social delivery hygiene",
  flags: [
    { name: "--platform", type: "string", required: false, default: "both", description: "Target platform preset: x | linkedin | both" },
  ],
  positional: { name: "subcommand", description: "probe | check", required: true },
  subcommands: [
    { name: "probe", description: "Run ffprobe and report codec, dimensions, fps, pix_fmt, color tags, duration, size, and MP4 faststart", flags: [], output: {}, examples: [{ args: "mktg media probe clip.mp4 --json", description: "Probe a video file" }] },
    { name: "check", description: "Validate upload cap (<= 50 MiB), H.264 yuv420p, faststart, and bt709 color tags", flags: [{ name: "--platform", type: "string", required: false, default: "both", description: "x | linkedin | both" }], output: {}, examples: [{ args: "mktg media check clip.mp4 --platform x --json", description: "Check video delivery hygiene" }] },
  ],
  output: {},
  examples: [
    { args: "mktg media probe clip.mp4 --json", description: "Inspect video metadata" },
    { args: "mktg media check clip.mp4 --platform both --json", description: "Verify X/LinkedIn upload specs" },
  ],
  vocabulary: ["media probe", "media check", "ffprobe", "video hygiene", "faststart", "yuv420p", "bt709"],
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

async function probeMedia(filePath: string) {
  const resolved = resolve(filePath);
  const info = await stat(resolved);
  const proc = spawnSync(
    "ffprobe",
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", resolved],
    { encoding: "utf-8", timeout: 15_000 },
  );
  if (proc.error) {
    throw new Error(`ffprobe failed: ${proc.error.message}`);
  }
  if (proc.status !== 0) {
    throw new Error(`ffprobe exited ${proc.status}: ${(proc.stderr || "").trim()}`);
  }
  const parsed = JSON.parse(proc.stdout) as {
    format?: { format_name?: string; duration?: string };
    streams?: Array<Record<string, unknown>>;
  };
  const streams = parsed.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  const faststart = await detectFaststart(resolved);

  return {
    file: resolved,
    bytes: info.size,
    sizeMiB: Math.round((info.size / (1024 * 1024)) * 100) / 100,
    container: parsed.format?.format_name ?? null,
    durationSec: parsed.format?.duration ? Math.round(Number(parsed.format.duration) * 100) / 100 : null,
    faststart,
    hasAudio: Boolean(audio),
    video: video
      ? {
          codec: String(video.codec_name ?? ""),
          width: Number(video.width ?? 0),
          height: Number(video.height ?? 0),
          pixFmt: String(video.pix_fmt ?? ""),
          fps: parseFps(typeof video.r_frame_rate === "string" ? video.r_frame_rate : undefined),
          colorSpace: typeof video.color_space === "string" ? video.color_space : null,
          colorPrimaries: typeof video.color_primaries === "string" ? video.color_primaries : null,
          colorTransfer: typeof video.color_transfer === "string" ? video.color_transfer : null,
        }
      : null,
  };
}

export const handler: CommandHandler = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  let platform = "both";
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--platform" && args[i + 1]) {
      platform = args[i + 1]!;
      i++;
      continue;
    }
    if (a.startsWith("--platform=")) {
      platform = a.slice("--platform=".length);
      continue;
    }
    if (!a.startsWith("--")) positional.push(a);
  }

  const sub = positional[0];
  const target = positional[1];
  if (!sub || (sub !== "probe" && sub !== "check")) {
    return invalidArgs("Usage: mktg media <probe|check> <file> [--platform x|linkedin|both] [--json]");
  }
  if (!target) {
    return invalidArgs(`Missing file path for 'mktg media ${sub}'`, [`Usage: mktg media ${sub} <file> --json`]);
  }
  const fullPath = target.startsWith("/") ? target : resolve(flags.cwd, target);
  if (!(await Bun.file(fullPath).exists())) {
    return notFound(`media file: ${target}`);
  }

  let report;
  try {
    report = await probeMedia(fullPath);
  } catch (err) {
    return ioError(fullPath, err instanceof Error ? err.message : String(err));
  }

  if (sub === "probe") return ok(report);

  const checks: Array<{ name: string; pass: boolean; detail: string; severity: "error" | "warn" }> = [];
  checks.push({
    name: "size-limit",
    pass: report.bytes <= MAX_UPLOAD_BYTES,
    detail: `${report.sizeMiB} MiB (limit 50 MiB)`,
    severity: "error",
  });
  checks.push({
    name: "h264-codec",
    pass: report.video?.codec === "h264",
    detail: report.video ? `codec=${report.video.codec}` : "no video stream",
    severity: "error",
  });
  checks.push({
    name: "pix-fmt-yuv420p",
    pass: report.video?.pixFmt === "yuv420p",
    detail: report.video ? `pix_fmt=${report.video.pixFmt}` : "no video stream",
    severity: "error",
  });
  checks.push({
    name: "mp4-faststart",
    pass: report.faststart === true,
    detail: report.faststart === true ? "moov before mdat" : report.faststart === false ? "moov after mdat (re-encode with -movflags +faststart)" : "unknown atom layout",
    severity: "error",
  });
  checks.push({
    name: "bt709-color-tags",
    pass: report.video?.colorSpace === "bt709" && report.video?.colorPrimaries === "bt709",
    detail: `color_space=${report.video?.colorSpace ?? "unset"}, color_primaries=${report.video?.colorPrimaries ?? "unset"}`,
    severity: "warn",
  });
  checks.push({
    name: "audio-track",
    pass: report.hasAudio,
    detail: report.hasAudio ? "audio stream present" : "silent clip (confirm captions cover the message)",
    severity: "warn",
  });

  const errors = checks.filter((c) => c.severity === "error" && !c.pass);
  const warnings = checks.filter((c) => c.severity === "warn" && !c.pass);
  return ok({
    platform,
    ok: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    probe: report,
    checks,
  });
};
