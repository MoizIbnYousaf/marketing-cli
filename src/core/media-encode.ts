import { spawnSync } from "node:child_process";
import { mkdtemp, rm, link } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { type CommandResult, err, ok } from "../types";
import { invalidArgs, ioError, missingDep } from "./errors";
import { probeMedia, runChecks } from "./media-inspection";

const MIN_1080P_KBPS = 600;
type Options = ReadonlyMap<string, string | true>;

function deliveryFilter(preset: string, fps: number, hdr: boolean) {
  const filters: string[] = [];
  if (hdr)
    filters.push(
      "zscale=t=linear:npl=100",
      "format=gbrpf32le",
      "zscale=p=bt709",
      "tonemap=tonemap=mobius:desat=1",
      "zscale=t=bt709:m=bt709:r=tv",
    );
  if (preset !== "master") {
    const [w, h] = preset === "vertical" ? [1080, 1920] : [1920, 1080];
    filters.push(
      "scale='min(" +
        w +
        ",iw)':'min(" +
        h +
        ",ih)':force_original_aspect_ratio=decrease:flags=lanczos:out_color_matrix=bt709",
    );
  }
  filters.push("pad=ceil(iw/2)*2:ceil(ih/2)*2");
  if (fps) filters.push("fps=" + fps);
  filters.push("format=yuv420p", "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709");
  return filters.join(",");
}

export async function encodeDelivery(
  source: string,
  target: string | undefined,
  opts: Options,
  cwd: string,
  dryRun: boolean,
): Promise<CommandResult> {
  if (!target) return invalidArgs("Usage: mktg media encode <input> <output.mp4> [--audio-file mix.wav | --mute]");
  const out = resolve(cwd, target);
  const preset = opts.get("--preset") ?? "x";
  if (typeof preset !== "string" || !["x", "linkedin", "vertical", "master"].includes(preset))
    return invalidArgs("Use --preset x, linkedin, vertical or master.");
  const fps = Number(opts.get("--fps") ?? (preset === "master" ? 0 : 60));
  const crf = Number(opts.get("--crf") ?? (preset === "master" ? 18 : 20));
  const maxMiB = Number(opts.get("--max-mib") ?? 50);
  const preview = opts.has("--preview-sec") ? Number(opts.get("--preview-sec")) : undefined;
  const maxBytes = Math.floor(maxMiB * 1024 * 1024);
  const twoPass = opts.has("--two-pass");
  const mix = opts.get("--audio-file");
  const mute = opts.has("--mute");
  for (const arg of ["--fps", "--crf", "--max-mib", "--preview-sec", "--audio-file"]) {
    if (opts.get(arg) === true || opts.get(arg) === "") return invalidArgs("Missing value for " + arg);
  }
  if (opts.has("--fps") && ![30, 60].includes(fps)) return invalidArgs("Use --fps 30 or 60.");
  if (!Number.isInteger(crf) || crf < 1 || crf > 51) return invalidArgs("Use --crf from 1 to 51.");
  if (twoPass && opts.has("--crf")) return invalidArgs("Choose either --two-pass or --crf.");
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) return invalidArgs("Use a positive --max-mib.");
  if (preview !== undefined && (!Number.isFinite(preview) || preview <= 0))
    return invalidArgs("Use a positive --preview-sec.");
  if (mute && (mix || opts.has("--loudnorm"))) return invalidArgs("Choose --mute or a soundtrack.");
  const audioPath = typeof mix === "string" ? resolve(cwd, mix) : undefined;
  if (out === source || out === audioPath) return invalidArgs("Choose an output different from both inputs.");
  if (!/\.mp4$/i.test(out)) return invalidArgs("Use an .mp4 output path.");
  let input, audio;
  try {
    input = await probeMedia(source);
    if (audioPath) audio = await probeMedia(audioPath);
  } catch (e) {
    return ioError("media input", String(e));
  }
  if (!input.video) return invalidArgs("The input has no video stream.");
  if (audioPath && !audio?.audio) return invalidArgs("The replacement file has no audio stream.");
  if (input.isHdr) {
    if (!opts.has("--tonemap"))
      return err(
        "HDR_TONEMAP_REQUIRED",
        "This input needs conversion to SDR.",
        ["Use --tonemap with zscale and tonemap available."],
        2,
      );
    const filters = spawnSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8", timeout: 10000 });
    if (!/\bzscale\b/.test(filters.stdout ?? "") || !/\btonemap\b/.test(filters.stdout ?? ""))
      return missingDep("FFmpeg with zscale and tonemap", ["Install an FFmpeg build with libzimg."]);
  }
  const seconds = input.video.durationSec ?? input.durationSec;
  const duration = preview ? Math.min(preview, seconds ?? preview) : seconds;
  const audioSeconds = audio?.audio?.durationSec ?? audio?.durationSec;
  if (
    audioPath &&
    (!audioSeconds ||
      !duration ||
      audioSeconds < duration - 0.05 ||
      (!preview && Math.abs(audioSeconds - duration) > 0.05))
  ) {
    return invalidArgs(
      "Align the replacement track to the picture within 50 ms. For a preview, supply enough audio for the requested duration.",
    );
  }
  const includeAudio = !mute && (Boolean(audioPath) || input.hasAudio);
  if (!includeAudio && opts.has("--loudnorm")) return invalidArgs("Loudness normalization needs audio.");
  const audioMode = !includeAudio ? "none" : audioPath ? "replacement" : "source";
  const kbps = preset === "master" || audioPath ? 256 : 160;
  if (twoPass && !duration) return invalidArgs("Two-pass encoding needs a known duration.");
  const videoKbps = twoPass
    ? Math.floor((maxBytes * 0.94 * 8) / duration! / 1000) - (includeAudio ? kbps : 0)
    : null;
  if (videoKbps !== null && videoKbps < MIN_1080P_KBPS)
    return invalidArgs("Insufficient bitrate for this duration. Increase --max-mib or shorten the video.");
  const videoOpts = [
    "-vf",
    deliveryFilter(preset, fps, input.isHdr),
    "-c:v",
    "libx264",
    "-profile:v",
    "high",
    "-preset",
    "fast",
    // x264 chooses a conforming level for the actual size, rate and bitrate.
    ...(videoKbps !== null
      ? ["-b:v", videoKbps + "k"]
      : ["-crf", String(crf), ...(preset === "master" ? [] : ["-maxrate", "14000k", "-bufsize", "28000k"])]),
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
  ];
  const start = ["-nostdin", "-v", "error", "-y", "-i", source];
  const trim = preview ? ["-t", String(duration)] : [];
  const inputs = audioPath ? ["-i", audioPath] : [];
  const audioOpts = includeAudio
    ? [
        "-map",
        audioPath ? "1:a:0" : "0:a:0",
        "-c:a",
        "aac",
        "-b:a",
        kbps + "k",
        "-ar",
        "48000",
        "-ac",
        "2",
        ...(opts.has("--loudnorm") ? ["-af", "loudnorm=I=-14:TP=-1.0:LRA=11"] : []),
      ]
    : ["-an"];
  const commands = (dir: string, file: string) => {
    const log = ["-passlogfile", join(dir, "video")];
    const common = [...trim, "-map", "0:v:0", ...videoOpts];
    const pass1 = [...start, ...common, "-an", "-pass", "1", ...log, "-f", "null", "-"];
    const last = [
      ...start,
      ...inputs,
      ...common,
      ...(twoPass ? ["-pass", "2", ...log] : []),
      ...audioOpts,
      "-map_metadata",
      "-1",
      "-map_chapters",
      "-1",
      "-movflags",
      "+faststart+write_colr",
      file,
    ];
    return twoPass ? [pass1, last] : [last];
  };
  const details = { preset, out, twoPass, videoKbps, audioMode };
  if (dryRun) {
    const steps = commands("<temporary-directory>", out).map((args) => ["ffmpeg", ...args]);
    return ok({ ...details, dryRun: true, command: steps.at(-1), commands: steps });
  }
  // Render on the destination volume. A failed pass or stale target cannot
  // truncate the source or overwrite an unrelated prior export.
  let dir: string | undefined;
  try {
    dir = await mkdtemp(join(dirname(out), ".mktg-encode-"));
    const file = join(dir, "result.mp4");
    const steps = commands(dir, file);
    for (const [index, cmd] of steps.entries()) {
      const proc = spawnSync("ffmpeg", cmd, { encoding: "utf8", timeout: 300_000 });
      if (proc.status !== 0)
        return err(
          "FFMPEG_ERROR",
          "Encode pass " + (index + 1) + " failed. " + (proc.error?.message ?? proc.stderr?.slice(-350)),
          ["Verify the input and FFmpeg build."],
          4,
        );
    }
    const probe = await probeMedia(file);
    if (probe.hasAudio !== includeAudio)
      return err("FFMPEG_ERROR", "Unexpected output audio streams.", ["Check input streams."], 4);
    const report = runChecks(probe, preset, maxBytes, false, Boolean(audioPath));
    if (audioPath && !report.checks.some((c) => c.name === "audible-track" && c.pass)) {
      return err(
        "FFMPEG_ERROR",
        "Replacement audio was silent or unmeasurable.",
        ["Provide a non-silent effects or voice track."],
        4,
      );
    }
    await link(file, out);
    return ok({
      ...details,
      passes: steps.length,
      bytes: probe.bytes,
      sizeMiB: probe.sizeMiB,
      ratio: input.bytes > 0 ? Math.round((probe.bytes / input.bytes) * 100) / 100 : null,
      verified: report.ok,
      checks: report.checks,
      probe: { ...probe, file: out },
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST")
      return err("CONFLICT", "Output already exists.", ["Choose a new output path."], 2);
    return ioError(out, String(e));
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
