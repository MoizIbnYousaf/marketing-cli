// A kit can come from the CLI template or an existing Markdown brand book.
// Read explicit labels and sections. Never turn descriptive prose into palette guesses.
type Fields = Map<string, string>;
const cleaned = (s: string) => s.replace(/[*_`]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
function sections(content: string) {
  const groups = new Map<string, string[]>();
  let lines: string[] = [];
  let fence = "";
  for (const source of content.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const line = source.trim();
    const marker = line.match(/^(?:```+|~~~+)/)?.[0];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = "";
      continue;
    }
    if (fence) continue;
    const header = line.match(/^#{1,3}\s+(.+?)\s*#*$/);
    if (header) {
      const name = cleaned(header[1]!);
      lines = groups.get(name) ?? [];
      groups.set(name, lines);
    } else if (line) lines.push(line);
  }
  return groups;
}
const lookup = (fields: Fields, ...labels: string[]) => {
  for (const key of labels) if (fields.has(key)) return fields.get(key)!;
  return null;
};
function labelled(lines: string[]) {
  const fields: Fields = new Map();
  for (const line of lines) {
    const row = line.replace(/^(?:[-*+]\s+)/, "").trim();
    const pair = row.startsWith("|")
      ? row.split("|").slice(1, 3)
      : (row.match(/^\*\*([^*]+?)\*\*\s*:?\s*(.+)$/)?.slice(1) ?? row.match(/^([^:]{1,55}):\s*(.+)$/)?.slice(1));
    if (!pair?.[0] || !pair[1]) continue;
    const key = cleaned(pair[0]).replace(/:$/, "").trim();
    const value = pair[1].trim();
    if (!fields.has(key) && value && !/^(?:\[TO FILL OUT\]|TBD|TODO|[-: ]+)$/i.test(value)) fields.set(key, value);
  }
  return fields;
}
export function parseCreativeKit(content: string) {
  const groups = sections(content);
  const get = (...names: string[]) => names.flatMap((name) => groups.get(name) ?? []);
  const colors = labelled(
    get("brand colors", "colors", "brand colours", "colours", "color palette", "colour palette", "palette"),
  );
  const typography = labelled(get("typography", "typefaces", "fonts"));
  const style = labelled(get("visual style", "visual direction"));
  const visual = labelled(get("visual brand style"));
  const color = (...keys: string[]) => {
    const value = lookup(
      colors,
      ...keys,
      ...keys.map((key) => "website " + key),
      ...keys.map((key) => "web " + key),
    );
    return value?.match(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3})\b/i)?.[0] ?? value;
  };
  const text = color("text", "foreground", "working text", "body text");
  return {
    colors: {
      primary: color("primary", "primary color", "primary colour"),
      secondary: color("secondary", "secondary color", "secondary colour"),
      accent: color("accent", "action accent", "working action accent", "working accent"),
      background: color("background", "canvas", "working canvas", "background color", "background colour"),
      ...(text ? { text } : {}),
    },
    typography: {
      headings: lookup(typography, "headings", "heading", "heading font", "headline"),
      body: lookup(typography, "body", "body font", "body text"),
      code: lookup(typography, "code", "mono", "monospace"),
    },
    visual: {
      mood: lookup(style, "mood"),
      photography: lookup(style, "photography"),
      icons: lookup(style, "icons", "icon", "iconography"),
    },
    visualBrandStyle: {
      primaryAesthetic: lookup(visual, "primary aesthetic"),
      lighting: lookup(visual, "lighting"),
      backgrounds: lookup(visual, "backgrounds", "background"),
      composition: lookup(visual, "composition") ?? (get("composition").join("\n") || null),
      mood: lookup(visual, "mood"),
      avoid: lookup(visual, "avoid"),
      referencePrompts: lookup(visual, "reference prompts", "reference prompt"),
    },
  };
}
