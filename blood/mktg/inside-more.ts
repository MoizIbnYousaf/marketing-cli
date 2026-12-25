// What the command in Blood has and today's has not, in the words of its description.
type Flag = { name: string; type: string; required: boolean; default?: string; description: string };
type Command = { flags: Flag[]; subcommands?: Command[]; name: string; description: string; positional?: { name: string; description: string; required: boolean }; output?: Record<string, string>; examples?: { args: string; description: string }[] };

const flag = (name: string, description: string, type = "string", required = false): Flag => ({ name, type, required, description });
const AS = flag("--as", "Who you are, the same name every time, such as codex", "string", true);

/** `name`: the command. Everything else stays as it is described today. */
export function more(name: string, today: unknown): unknown {
  if (name === "setup-rex") return {
    "name": "setup-rex",
    "description": "Install Marketing Studio actions and the native Rex radar. Check all destinations first and leave init.lua untouched.",
    "flags": [],
    "output": {
      "dryRun": "boolean - preview only",
      "changed": "boolean - links installed or planned",
      "blocked": "boolean - a destination is already in use",
      "configDir": "string - Rex module directory",
      "binDir": "string - helper directory",
      "initPath": "string - config file left untouched",
      "initSymlink": "boolean - whether init.lua is a symlink",
      "initLoaded": "boolean - whether init.lua already loads mktg",
      "snippet": "string - Lua line to load Marketing Studio, empty when a host already owns the radar or installation is blocked",
      "verifyCommand": "string - how to recheck the config",
      "checked": "boolean - Rex verified the supplied module without warnings",
      "module": "string or null - selected radar module when supported",
      "links": "array - each file, source, destination and status"
    },
    "examples": [
      {
        "args": "mktg setup-rex --dry-run --json",
        "description": "Check the four paths and the Rex module before installing"
      },
      {
        "args": "mktg setup-rex --json --fields changed,checked,snippet",
        "description": "Install and see what to load in Rex"
      }
    ],
    "vocabulary": [
      "rex",
      "studio",
      "radar",
      "pane",
      "block",
      "setup"
    ]
  };
  if (name === "setup") {
    const setup = structuredClone(today) as Command;
    setup.flags.push(
      flag("--prompt", "Print the universal copy-paste prompt to set up marketing-cli in any coding agent", "boolean"),
      flag("--rex", "Link Marketing Studio custom blocks and helpers for Rex without modifying init.lua", "boolean"),
    );
    return setup;
  }
  if (name === "seo") {
    const seo = structuredClone(today) as Command;
    const health = seo.subcommands?.find((s) => s.name === "health");
    if (health) health.flags.push(flag("--strict", "Include OpenSEO parity fault checks (broken-page, rate-limited-page, redirect-loop, no-outgoing-links, canonicalized-page)", "boolean"));
    const others = seo.subcommands?.find((s) => s.name === "others");
    if (others) {
      others.flags.push(
        flag("--find", "Discover competing domains in Google organic search instead of comparing saved ones", "boolean"),
        flag("--seeds", "Comma-separated seed keywords for --find (defaults to followed searches)"),
      );
    }
    seo.subcommands?.push(
      {
        name: "metrics",
        description: "Fetch batch volume, difficulty, CPC, and intent for specific keywords. Free dry-run price check first",
        flags: [],
        positional: { name: "words", description: "Comma-separated keywords (defaults to followed searches)", required: false },
        output: { words: "string", volume: "number | null", difficulty: "number | null", intent: "string | null", cpc: "number | null" },
        examples: [{ args: 'mktg seo metrics "coffee beans,espresso" --dry-run --json', description: "Check price first" }],
      },
      {
        name: "indexnow",
        description: "Set up, verify, or submit changed URLs via IndexNow (Bing, Yandex, Yep). Requires --confirm before submitting",
        flags: [
          flag("--urls", "Comma-separated URLs on your site to submit"),
          flag("--confirm", "Explicit confirmation before submitting URLs to IndexNow", "boolean"),
        ],
        positional: { name: "action", description: "setup | check | submit", required: false },
        output: { host: "string", keyLocation: "string", status: "string", message: "string" },
        examples: [
          { args: "mktg seo indexnow setup --json", description: "Create or view the IndexNow verification key" },
          { args: "mktg seo indexnow check --json", description: "Verify https://<host>/<key>.txt" },
          { args: 'mktg seo indexnow submit --urls https://example.com/pricing --confirm --json', description: "Notify IndexNow participants" },
        ],
      },
    );
    return seo;
  }
  if (name !== "cmo") return today;
  const cmo = structuredClone(today) as Command;
  const listen = cmo.subcommands!.find((s) => s.name === "listen")!;
  listen.flags.push(
    flag("--follow", "Go on until you are stopped: one line of JSON for each message, answer, yes, no, change and feedback, with all it takes to answer it. Works with Studio closed too", "boolean"),
    flag("--since", "With --follow: the n of the last line you have. Everything after it comes. Left out, it goes on after the last line you got"),
  );
  listen.output!["n?"] = "With --follow: the number of the line, which only grows. again: true says that you may have had it before";
  listen.output!["kind?"] = "With --follow: listening (the first line, with answer: how to answer), studio (it was opened or closed), message, answer, point, feedback, yes, no, back, edited, moved, posted, doubt";
  listen.examples!.push({ args: "mktg cmo listen --follow --as codex", description: "Hear everything the person says, line by line" });
  cmo.subcommands!.push(
    {
      name: "doubt", description: "Mark words that you are not sure of, before the person looks. They see a quiet note there and answer it with one press, or not at all. At most five in one thing",
      flags: [AS, flag("--post", "The id of the post they stand in"), flag("--file", "Or the file of the project"), flag("--move", "Or the id of the move of the plan"), flag("--why", "Why you are not sure, in one short sentence", "string", true)],
      output: { id: "The id of the note", words: "The exact words" },
      examples: [{ args: 'mktg cmo doubt "from $18" --post 7 --why "I took the price from the old menu" --as codex', description: "Say what you assumed" }],
    },
    {
      name: "sure", description: "Take a note of doubt back, by its id", flags: [AS], output: { open: "Array<doubt>: the ones that are left" },
      examples: [{ args: "mktg cmo sure 3 --as codex", description: "You found the source" }],
    },
  );
  return cmo;
}
