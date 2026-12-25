// Calls of `mktg transcribe` and `mktg voice` for same.ts, with stand-ins for Whisper and for ElevenLabs. Nothing here
// reaches either.
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Add = (more: { at?: string; writes?: boolean; env?: Record<string, string>; screen?: boolean; fuller?: boolean }, ...all: string[][]) => void;

/** One word for every tone it hears. */
const WHISPER = `#!${process.execPath}
import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2), value = (name) => args[args.indexOf(name) + 1];
const file = readFileSync(value("-f")), sound = file.subarray(file.indexOf("data", 36) + 8), tokens = [];
for (let at = 0, from = -1; at + 640 <= sound.length; at += 640) {
  let loud = false;
  for (let i = at; i < at + 640; i += 2) loud ||= Math.abs(sound.readInt16LE(i)) > 600;
  if (loud && from < 0) from = at / 32;
  if (!loud && from >= 0) { tokens.push({ text: " caf\\u00c3", offsets: { from, to: from } }, { text: "\\u00a9", offsets: { from, to: at / 32 } }, { text: ".", offsets: { from: at / 32, to: at / 32 } }); from = -1; }
}
writeFileSync(value("--output-file") + ".json", JSON.stringify({ transcription: [{ tokens: [{ text: "[_BEG_]", offsets: { from: 0, to: 0 } }, ...tokens] }] }), "latin1");
`;
const model = (model_id: string, maximum_text_length_per_request: number, more: object = {}) =>
  ({ model_id, can_do_text_to_speech: true, can_use_style: false, maximum_text_length_per_request, model_rates: { character_cost_multiplier: 1, cost_discount_multiplier: 1 }, ...more });
const HEARD = "Two new teas. Mint, and ginger!";
const VOICES = [
  { voice_id: "calm1", name: "Calm Sarah", category: "premade", labels: { accent: "british", age: "young" }, description: "For stories", preview_url: "https://harbor.example/calm.mp3" },
  { voice_id: "tom", name: "Tom", preview_url: "javascript:x" }, { name: "Nobody" },
];

/** ElevenLabs, as its docs say. The key says what is wrong with it. */
async function elevenLabs(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url), key = request.headers.get("xi-api-key");
  if (key === "wrong") return Response.json({ detail: { status: "invalid_api_key", message: "Invalid API key" } }, { status: 401 });
  if (key === "busy") return Response.json({ detail: "Slow down" }, { status: 429 });
  if (key === "odd") return new Response("<h1>Hello</h1>");
  if (pathname === "/v1/user/subscription") return Response.json({ tier: key === "free" ? "free" : "creator", character_count: 1_000, character_limit: 10_000, next_character_count_reset_unix: 1_798_761_600 });
  if (pathname === "/v1/models") return Response.json([model("eleven_v4", 100_000), model("eleven_multilingual_v2", 60, { can_use_style: true }), model("eleven_flash_v2_5", 40_000, { model_rates: { character_cost_multiplier: 0.5 } }), model("scribe_v3", 1, { can_do_text_to_speech: false })]);
  if (pathname === "/v1/voices/calm1") return Response.json(VOICES[0]);
  if (pathname === "/v2/voices") return Response.json({ voices: searchParams.get("search") ? [] : VOICES, has_more: false });
  if (pathname === "/v1/speech-to-text") return Response.json({ text: HEARD, language_code: "eng", audio_duration_secs: 30.5, words: HEARD.split(/( )/).map((text, i) => ({ text, start: i, end: i + 0.9 })) });
  if (!pathname.endsWith("/calm1/with-timestamps")) return Response.json({ detail: [{ msg: "No such voice" }] }, { status: 422 });
  const characters = [...((await request.json()) as { text: string }).text];
  return Response.json({
    audio_base64: Buffer.alloc(characters.length * 1_600, characters.length).toString("base64"),
    alignment: { characters, character_start_times_seconds: characters.map((_, i) => i / 10), character_end_times_seconds: characters.map((_, i) => (i + 1) / 10) },
  }, { headers: { "request-id": `r${characters.length}`, "character-cost": String(characters.length) } });
}

export function sounds(add: Add, home: string, shop: string): void {
  const talk = join(shop, "talk"), says = [[1, 2], [12, 13], [13.5, 14], [20, 21]].map(([from, to]) => `between(t,${from},${to})`).join("+");
  mkdirSync(join(talk, "brand"), { recursive: true });
  mkdirSync(join(home, ".mktg/transcribe/models"), { recursive: true });
  for (const [name, text] of [["notes.txt", "Two new teas.\n"], ["empty.md", " \n"], ["keep.wav", ""], ["keep.wav.srt", "mine\n"], ["keep.mp3", "mine\n"]] as const) writeFileSync(join(talk, name), text);
  writeFileSync(join(home, ".mktg/transcribe/models/ggml-small.bin"), "");
  writeFileSync(join(home, "bin/whisper-cli"), WHISPER);
  writeFileSync(join(home, "bin/summarize"), "#!/bin/sh\nprintf 'Short: '; wc -c\n");
  for (const name of ["whisper-cli", "summarize"]) chmodSync(join(home, "bin", name), 0o755);

  if (Bun.which("ffmpeg")) {
    for (const [name, sound] of [["talk.wav", `0.3*sin(2*PI*440*t)*(${says})`], ["silent.wav", "0"]] as const) {
      if (Bun.spawnSync(["ffmpeg", "-v", "error", "-nostdin", "-f", "lavfi", "-i", `aevalsrc='${sound}':d=30:s=16000`, name], { cwd: talk }).exitCode !== 0) throw new Error(`ffmpeg ${name}`);
    }
    symlinkSync("talk.wav", join(talk, "link.wav"));
    add({ at: "talk", writes: true }, ...[[], ["--words"], ["--keep-wav"], ["--output", "a/b", "--language", "fr"], ["--summarize"]].map((flags) => ["transcribe", "talk.wav", ...flags]), ["transcribe", "silent.wav"], ["transcribe", "link.wav", "--words"]);
    add({ at: "talk", writes: true, fuller: true }, ["transcribe", "talk.wav", "--model", "tiny"]);
    add({ at: "talk", fuller: true }, ["transcribe"], ["transcribe", "nothing.wav"], ["transcribe", "notes.txt"], ["transcribe", "../talk/talk.wav"], ["transcribe", "talk%2ewav"], ["transcribe", "http://10.0.0.1/a.mp3"], ["transcribe", "ftp://harbor.example/a.mp3"], ["transcribe", "--input", "[]"]);
    add({ at: "talk", fuller: true }, ...[["--with", "siri"], ["--with", "elevenlabs"], ["--with", "elevenlabs", "--model", "tiny"], ["--model", "huge"], ["--threads", "0"], ["--output", "../out"], ["--dry-run"], ["--dry-run", "--summarize", "--keep-wav", "--model", "medium", "--language", "de", "--threads", "8"], ["--input", "{\"threads\":\"2\",\"model\":7,\"confirm\":\"yes\"}", "--dry-run"]].map((flags) => ["transcribe", "talk.wav", ...flags]),
      ["transcribe", "keep.wav", "--dry-run"], ["transcribe", "https://harbor.example/talk", "--dry-run"], ["transcribe", "--input", "{\"source\":\"talk.wav\",\"model\":\"base\",\"threads\":2,\"keepWav\":true,\"output\":\"out\"}", "--dry-run"]);
  }

  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: elevenLabs });
  server.unref();
  const by = (key: string): Record<string, string> => ({ ELEVENLABS_API_KEY: key, MKTG_ELEVENLABS_API: `http://127.0.0.1:${server.port}` });
  const yes = ["--yes-by", "Ana", "--said", "Yes, do it"], long = "Two new teas. ".repeat(500);
  for (const [folder, voice] of [["spoken", { id: "calm1", name: "Calm Sarah", model: "eleven_v4", settings: { stability: 0.4 } }], ["cut", { id: "calm1", name: "Calm Sarah", model: "eleven_multilingual_v2", settings: {} }], ["half", { id: "calm1", name: "Calm Sarah", model: "eleven_flash_v2_5", settings: { speed: 1.1 } }], ["damaged", { id: "calm1", settings: { speed: 9 } }]] as const) {
    mkdirSync(join(shop, folder, "brand"), { recursive: true });
    writeFileSync(join(shop, folder, "brand/spoken-voice.json"), JSON.stringify(voice));
    writeFileSync(join(shop, folder, "old.mp3"), "mine");
    writeFileSync(join(shop, folder, "talk.mp3"), "a recording");
    writeFileSync(join(shop, folder, "script.txt"), "  Two new teas at the harbor. Mint \u{1f375} and ginger, from Monday on.\n\nCome in! [laughs] They are four dollars a cup, and the second one is free.\n");
  }
  for (const key of ["", "good", "free", "wrong", "busy", "odd"]) {
    add({ at: "talk", env: by(key), fuller: true }, ["voice"], ["voice", "list"], ["voice", "say", "Two new teas.", "--out", "a.mp3"], ["voice", "use", "calm1", "--dry-run"]);
    add({ at: "spoken", env: by(key), fuller: true }, ["voice"], ["voice", "say", "Two new teas.", "--out", "a.mp3", "--dry-run"], ["transcribe", "talk.mp3", "--with", "elevenlabs", "--dry-run"]);
  }
  add({ at: "spoken", env: by("good"), screen: true }, ["voice"], ["voice", "list"], ["voice", "list", "--find", "deep"], ["voice", "say", "script.txt", "--out", "a.mp3", "--dry-run"]);
  add({ at: "damaged", env: by("good"), fuller: true }, ["voice"], ["voice", "use", "calm1"], ["voice", "use", "calm1", "--confirm", "--dry-run"], ["voice", "say", "a", "--out", "a.mp3"]);
  add({ at: "spoken", env: by("good"), fuller: true }, ["voice", "sing"], ["voice", "list", "more"], ["voice", "use"], ["voice", "use", "../calm1"], ["voice", "use", "nobody"], ["voice", "use", "calm1"], ["voice", "use", "calm1", "--speed", "1.1", "--dry-run"], ["voice", "use", "calm1", "--style", "0.1", "--dry-run"], ["voice", "use", "calm1", "--stability", "1.5"], ["voice", "use", "calm1", "--model", "none", "--dry-run"], ["voice", "use", "calm1", "--model", "eleven_multilingual_v2", "--style", "0.1", "--speed", " 1.10 ", "--similarity", ".5", "--dry-run"],
    ["voice", "say"], ["voice", "say", "a"], ["voice", "say", "a", "--out", "a.wav"], ["voice", "say", "a", "--out", "../a.mp3"], ["voice", "say", "a", "--out", "brand/spoken-voice.json/a.mp3"], ["voice", "say", "none.txt", "--out", "a.mp3"], ["voice", "say", " ", "--out", "a.mp3"], ["voice", "say", "a", "--out", "old.mp3"], ["voice", "say", "a", "b", "--out", "a.mp3"], ["voice", "say", "../talk/notes.txt", "--out", "a.mp3"], ["voice", "say", "a", "--out", "old.mp3", "--captions", "--dry-run"], ["voice", "say", long, "--out", "a.mp3", "--dry-run"]);
  for (const at of ["spoken", "cut", "half"]) add({ at, env: by("good"), writes: true }, ["voice", "say", "script.txt", "--out", "a/b.mp3", "--captions"], ["voice", "say", "Two new teas.", "--out", "old.mp3", "--confirm"], ["voice", "say", long, "--out", "a.MP3", "--captions"], ["voice", "say", long, "--out", "a.mp3", ...yes], ["voice", "use", "calm1", "--name", "Sarah", "--confirm"], ["voice", "use", "tom", "--confirm"], ["transcribe", "talk.mp3", "--with", "elevenlabs"], ["transcribe", "talk.mp3", "--with", "elevenlabs", "--output", "words", ...yes], ["transcribe", "talk.mp3", "--with", "elevenlabs", "--words", "--language", "en", ...yes]);
  add({ at: "talk", writes: true }, ["voice", "use", "calm1"], ["voice", "use", "calm1", "--name", "Sarah", "--speed", "0.9"]);
}
