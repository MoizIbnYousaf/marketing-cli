// mktg: the words a reader sees in a page, line for line, so a check on the
// copy is not fooled by the tags or code around it. No I/O.

const PLAIN_FILE_RE = /\.(?:md|mdx|txt)$/i;
const MARKUP_FILE_RE = /\.(?:html?|svg|xhtml)$/i;
/** Pages written as code. Their comments never reach the reader. */
const CODE_PAGE_RE = /\.(?:tsx|jsx|vue|svelte|astro)$/i;
const COMMENT_RE = /\/\*[\s\S]*?\*\/|(?<![:"'\w])\/\/[^\n]*/g;
const UNSEEN_RE = /<(script|style)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi;
const TAG_RE = /<[^>]*>/g;
/** Settings for the browser. Nobody reads them. */
const SETTING_TAG_RE = /^<meta\b[^>]*\b(?:name|http-equiv)\s*=\s*["']?(?:viewport|theme-color|color-scheme|robots|generator|referrer|content-security-policy|x-ua-compatible)\b/i;
/** Read out or shown somewhere, or the link that gives a claim its source. */
const SPOKEN_ATTRIBUTE_RE = /\b(?:alt|title|content|placeholder|aria-label|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const ENTITIES: Readonly<Record<string, string>> = { "&nbsp;": " ", "&amp;": "&", "&quot;": "\"", "&#39;": "'", "&rsquo;": "\u2019", "&mdash;": "\u2014", "&#8212;": "\u2014" };

const lineBreaks = (text: string): string => text.replace(/[^\n]/g, "");

export const isCodePage = (file: string): boolean => CODE_PAGE_RE.test(file);

/** False for pictures, PDFs and anything else whose words only a person can read. */
export const canReadCopy = (file: string): boolean => [PLAIN_FILE_RE, MARKUP_FILE_RE, CODE_PAGE_RE].some((re) => re.test(file));

export const readableText = (file: string, text: string): string => {
  const isCode = isCodePage(file);
  if (!isCode && !MARKUP_FILE_RE.test(file)) return text;
  return (isCode ? text.replace(COMMENT_RE, lineBreaks) : text.replace(UNSEEN_RE, lineBreaks))
    .replace(TAG_RE, (tag) => SETTING_TAG_RE.test(tag) ? lineBreaks(tag) : ` ${Array.from(tag.matchAll(SPOKEN_ATTRIBUTE_RE), (m) => (m[1] ?? m[2] ?? "").replace(/\n/g, " ")).join(" ")} ${lineBreaks(tag)}`)
    .replace(/&(?:nbsp|amp|quot|rsquo|mdash|#39|#8212);/g, (entity) => ENTITIES[entity]!)
    .replace(/[^\S\n]+/g, " ");
};
