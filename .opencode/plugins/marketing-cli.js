import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const pluginDir = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(pluginDir, "../../skills");

function unquote(value) {
  if (value.length < 2) return value;
  const quote = value[0];
  if ((quote !== '"' && quote !== "'") || value[value.length - 1] !== quote) return value;
  const inner = value.slice(1, -1);
  return quote === '"' ? inner.replace(/\\(["\\])/g, "$1") : inner.replace(/''/g, "'");
}

function parseFrontmatter(content) {
  const block = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!block) return null;
  const lines = block[1].split(/\r?\n/);
  const fields = {};
  for (let i = 0; i < lines.length; i++) {
    const pair = lines[i].match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!pair) continue;
    const key = pair[1];
    const rest = pair[2].trim();
    if (rest === ">" || rest === "|" || rest === ">-" || rest === "|-") {
      const parts = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^[ \t]+/.test(lines[j]) || lines[j].trim() === "") {
          if (lines[j].trim()) parts.push(lines[j].trim());
        } else {
          break;
        }
      }
      fields[key] = parts.join(" ");
    } else {
      fields[key] = unquote(rest);
    }
  }
  return fields;
}

function loadSkills() {
  const skills = [];
  let entries;
  try {
    entries = fs.readdirSync(skillsDir);
  } catch {
    return skills;
  }
  for (const entry of entries) {
    let content;
    try {
      content = fs.readFileSync(path.join(skillsDir, entry, "SKILL.md"), "utf8");
    } catch {
      continue;
    }
    const block = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const fields = parseFrontmatter(content);
    if (!block || !fields || !fields.name) continue;
    const body = content.slice(block[0].length).replace(/^\r?\n/, "");
    skills.push({
      id: entry,
      name: fields.name,
      description: fields.description,
      path: path.join(skillsDir, entry, "SKILL.md"),
      content: body,
      commandable: fields["user-invocable"] !== "false" && fields.slash !== "false",
    });
  }
  return skills;
}

// V2 (OpenCode 2.x): register through plugin context transforms.
async function setup(ctx) {
  const skills = loadSkills();

  await ctx.skill.transform((editor) => {
    for (const skill of skills) {
      const record = {
        id: skill.id,
        name: skill.name,
        path: skill.path,
        location: skill.path,
        content: skill.content,
      };
      if (skill.description) record.description = skill.description;
      editor.add(record);
    }
  });

  await ctx.command.transform((editor) => {
    for (const skill of skills) {
      if (!skill.commandable) continue;
      editor.add({
        name: skill.name,
        description: skill.description,
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({
            ...prompt,
            sessionID,
            text: `Load and execute the \`${skill.name}\` skill.\n\n${prompt.text}`,
            delivery,
          });
        },
      });
    }
  });
}

// V1 (OpenCode 1.x): mutate the resolved config before it is applied.
async function server() {
  const skillCommands = {};
  for (const skill of loadSkills()) {
    if (!skill.commandable) continue;
    const command = {
      template: `Load and execute the \`${skill.name}\` skill.\n\n$ARGUMENTS`,
    };
    if (skill.description) command.description = skill.description;
    skillCommands[skill.name] = command;
  }

  return {
    config: async (config) => {
      config.skills = config.skills || {};
      config.skills.paths = config.skills.paths || [];
      if (!config.skills.paths.includes(skillsDir)) {
        config.skills.paths.push(skillsDir);
      }
      config.command = config.command || {};
      for (const [name, cmd] of Object.entries(skillCommands)) {
        if (!(name in config.command)) {
          config.command[name] = cmd;
        }
      }
    },
  };
}

// Dual-shape entrypoint: OpenCode V2 calls setup(), V1 calls server().
export const MarketingCliPlugin = {
  id: "marketing-cli",
  setup,
  server,
};

export default MarketingCliPlugin;
