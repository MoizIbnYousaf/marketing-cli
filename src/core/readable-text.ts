// mktg: the words a reader sees in an HTML or SVG file, line for line, so a
// check on the copy is not fooled by the tags around it. No I/O.

const MARKUP_FILE_RE = /\.(?:html?|svg|xhtml)$/i;
const UNSEEN_RE = /<(script|style)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi;
const TAG_RE = /<[^>]*>/g;
/** Read out or shown somewhere, or the link that gives a claim its source. */
const SPOKEN_ATTRIBUTE_RE = /\b(?:alt|title|content|placeholder|aria-label|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const ENTITIES: Readonly<Record<string, string>> = { "&nbsp;": " ", "&amp;": "&", "&quot;": "\"", "&#39;": "'", "&rsquo;": "\u2019", "&mdash;": "\u2014", "&#8212;": "\u2014" };

const lineBreaks = (text: string): string => text.replace(/[^\n]/g, "");

export const readableText = (file: string, text: string): string => {
  if (!MARKUP_FILE_RE.test(file)) return text;
  return text
    .replace(UNSEEN_RE, lineBreaks)
    .replace(TAG_RE, (tag) => ` ${Array.from(tag.matchAll(SPOKEN_ATTRIBUTE_RE), (m) => (m[1] ?? m[2] ?? "").replace(/\n/g, " ")).join(" ")} ${lineBreaks(tag)}`)
    .replace(/&(?:nbsp|amp|quot|rsquo|mdash|#39|#8212);/g, (entity) => ENTITIES[entity]!)
    .replace(/[^\S\n]+/g, " ");
};
