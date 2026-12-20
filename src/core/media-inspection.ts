import { spawnSync } from "node:child_process";
import { open, stat } from "node:fs/promises";
import { resolve } from "node:path";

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

export async function probeMedia(filePath: string) {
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
  const sideData = Array.isArray(video?.side_data_list)
    ? (video!.side_data_list as Array<Record<string, unknown>>)
    : [];
  const rotationEntry = sideData.find((d) => d.rotation !== undefined);
  const tags = video?.tags as Record<string, unknown> | undefined;
  const rotation =
    rotationEntry?.rotation !== undefined
      ? Number(rotationEntry.rotation)
      : tags?.rotate !== undefined
        ? Number(tags.rotate)
        : 0;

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

export function measureLoudnorm(
  filePath: string,
  targetLufs = -14,
  truePeak = -1.0,
  lra = 11,
): Record<string, string> | null {
  const proc = spawnSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-i",
      filePath,
      "-af",
      `loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=${lra}:print_format=json`,
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf-8", timeout: 120_000 },
  );
  if (proc.status !== 0) return null;
  const match = (proc.stderr || "").match(/\{\s*"input_i"[\s\S]*?\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as Record<string, string>;
  } catch {
    return null;
  }
}

export function runChecks(
  probe: Awaited<ReturnType<typeof probeMedia>>,
  platform: string,
  maxBytes: number,
  checkAudio: boolean,
  requireAudio = false,
) {
  const checks: Array<{ name: string; pass: boolean; detail: string; severity: "error" | "warn" }> = [];
  checks.push({
    name: "size-limit",
    pass: probe.bytes <= maxBytes,
    detail: `${probe.sizeMiB} MiB (limit ${Math.round((maxBytes / (1024 * 1024)) * 100) / 100} MiB)`,
    severity: "error",
  });
  checks.push({
    name: "h264-codec",
    pass: probe.video?.codec === "h264",
    detail: probe.video ? `codec=${probe.video.codec}` : "no video stream",
    severity: "error",
  });
  checks.push({
    name: "pix-fmt-yuv420p",
    pass: probe.video?.pixFmt === "yuv420p",
    detail: probe.video ? `pix_fmt=${probe.video.pixFmt}` : "no video stream",
    severity: "error",
  });
  checks.push({
    name: "mp4-faststart",
    pass: probe.faststart === true,
    detail:
      probe.faststart === true
        ? "moov before mdat"
        : probe.faststart === false
          ? "moov after mdat (re-encode with -movflags +faststart)"
          : "unknown atom layout",
    severity: "error",
  });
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
    pass:
      probe.video?.colorSpace === "bt709" &&
      probe.video?.colorPrimaries === "bt709" &&
      probe.video?.colorTransfer === "bt709",
    detail: `color_space=${probe.video?.colorSpace ?? "unset"}, color_primaries=${probe.video?.colorPrimaries ?? "unset"}, transfer=${probe.video?.colorTransfer ?? "unset"}`,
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
    severity: requireAudio ? "error" : "warn",
  });
  if ((checkAudio || requireAudio) && probe.hasAudio) {
    const loud = measureLoudnorm(probe.file);
    if (!loud) {
      checks.push({
        name: "loudness-ebur128",
        pass: false,
        detail: "Unable to measure the audio. Check FFmpeg and decode errors.",
        severity: requireAudio ? "error" : "warn",
      });
    } else {
      const lufs = Number(loud.input_i);
      const tp = Number(loud.input_tp);
      if (requireAudio)
        checks.push({
          name: "audible-track",
          pass: Number.isFinite(lufs) && Number.isFinite(tp),
          detail: "Finite integrated loudness and true peak required. Listen to confirm the content.",
          severity: "error",
        });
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
  return {
    platform,
    ok: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    probe,
    checks,
  };
}
