// What the Studio in Blood has and today's has not: addresses and actions in the words of their two lists.
const text = (max: number) => ({ type: "string", minLength: 1, maxLength: max });

export const MORE: [string, object][] = [
  ["action outbox.browser", {
    name: "outbox.browser", does: "Reserve one due, approved and definitely unsent post for the CMO in Terminal Browser. Opens the site without posting",
    who: "both", undo: null, saves: true, confirm: false, command: "mktg studio do outbox.browser",
    input: {
      $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", additionalProperties: false,
      required: ["id"],
      properties: {
        id: { ...text(40), description: "delivery[].outbox for a due post that needs retry, connect or post" },
        useExisting: { type: "boolean", description: "Reserve the handoff using an existing verified Terminal Browser tab. Opens no new tab" },
        agent: { ...text(64), pattern: "^[^<>]*$", description: "your own name, such as codex" },
      },
    },
  }],
  ["how outbox.browser", { doing: "Opening Terminal Browser for this post" }],
  ["action outbox.receipt", {
    name: "outbox.receipt", does: "Record the live permalink verified by the CMO for this exact browser handoff. Sends nothing",
    who: "cmo", undo: null, saves: true, confirm: false, command: "mktg studio do outbox.receipt",
    input: {
      $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", additionalProperties: false,
      required: ["agent", "id", "account", "platform", "url", "reservedAt", "verifiedAt"],
      properties: {
        agent: { ...text(64), pattern: "^[^<>]*$", description: "your own name, such as codex" },
        id: { ...text(40), description: "the reserved outbox ID" },
        account: { ...text(255), description: "verified identity matching handoff.expectedAccount" },
        platform: { type: "string", enum: ["x", "instagram", "youtube", "linkedin"] },
        url: { ...text(2000), description: "clean HTTPS permalink on the verified platform" },
        reservedAt: { ...text(40), format: "date-time", description: "handoff.reservedAt exactly as returned" },
        verifiedAt: { ...text(40), format: "date-time", description: "time the CMO saw the exact post on that account" },
      },
    },
  }],
  ["how outbox.receipt", { doing: "Recording the verified post link" }],
  ["action result.followers", {
    name: "result.followers", does: "Record an observed follower or subscriber count for a profile, once per UTC day",
    who: "cmo", undo: "Use result.followers with a later observation on the same day", saves: true, confirm: false,
    command: "mktg studio do result.followers",
    input: {
      $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", additionalProperties: false,
      required: ["agent", "platform", "handle", "value", "measuredAt"],
      properties: {
        agent: { ...text(64), pattern: "^[^<>]*$", description: "your own name, such as codex" },
        platform: { type: "string", pattern: "^[a-z0-9][a-z0-9._-]{0,63}$" },
        handle: { type: "string", pattern: "^@[A-Za-z0-9_.-]{1,100}$" },
        value: { type: "integer", minimum: 0, maximum: 100000000000 },
        source: { type: "string", enum: ["manual", "profile", "profile-and-metadata", "youtube-studio", "provider-api"], description: "Where this point-in-time count was observed" },
        measuredAt: { type: "string", format: "date-time", minLength: 17, maxLength: 40 },
      },
    },
  }],
  ["how result.followers", {}],
  ["GET /api/doubts", {
    method: "GET", path: "/api/doubts", params: ["fields"], errors: ["INTERNAL_ERROR"],
    description: "What the CMO is not sure of and nobody answered yet: exact words of a post, of a file or of a move of the plan, and why",
  }],
  ["action doubt.answer", {
    name: "doubt.answer", does: "Say whether something is right that the CMO is not sure of, or say it in your own words", who: "person", undo: null, saves: true, confirm: false, command: null,
    input: {
      $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", additionalProperties: false, required: ["id", "answer"],
      properties: { id: { type: "integer", exclusiveMinimum: 0, maximum: Number.MAX_SAFE_INTEGER }, answer: { type: "string", enum: ["right", "wrong", "said"] }, words: text(600) },
    },
  }],
  ["how doubt.answer", { instead: "Wait for their press. It comes with mktg cmo listen --follow" }],
];
