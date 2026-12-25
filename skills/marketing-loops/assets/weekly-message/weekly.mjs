#!/usr/bin/env node
// One marketing message a week, ready for the owner to send. It has no way to send anything:
// it reads and writes the files in its own folder and nothing else.
//
//   messages.md, people.txt, my-details.txt   what you and the owner write
//   this-week.html, reminder.ics              what the owner opens
//   plan.json                                 its memory: which message, for whom, in which week
//
//   node weekly.mjs                           keep the past, plan the coming year, write the page
//   node weekly.mjs --try 3,4,2,1             how long it lasts with that many names under each heading and my-details.txt
//                                             filled in. Writes nothing
//   node weekly.mjs sent|skip|later [week]    sent. Never again for this person. Did not go out and may come back
//
// A message without an answer counts as sent, so nobody is asked twice.
// --date 2027-01-04 acts as if today were that day. Exit 1 when a file needs a repair.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REST_DAYS = 90; // between two personal messages to one person
const GROUP_REST_DAYS = 28; // between two messages to a whole group, unless a date says otherwise
const DUE_A_WEEK = 12; // customers whose turn it is, the longest waiting first. The rest wait for the next week
const WEEKS = 52;
const HERE = dirname(fileURLToPath(import.meta.url));
const FIELDS = ["to", "subject", "use", "country", "topic", "true"];

const stop = (text) => { throw new Error(text); };
const at = (name) => join(HERE, name);
const save = (name, text) => { writeFileSync(at(`${name}.new`), text); renameSync(at(`${name}.new`), at(name)); };
const read = (name) => existsSync(at(name)) ? readFileSync(at(name), "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") : stop(`${name} is missing.`);
const linesOf = (name) => read(name).split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));

const plus = (day, n) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
const mondayOf = (day) => plus(day, -((new Date(day).getUTCDay() + 6) % 7));
const readDay = (text, where) => {
  const day = new Date(/^\d{4}-\d\d-\d\d$/.test(text) ? text : NaN);
  return !Number.isNaN(+day) && day.toISOString().startsWith(text) ? text : stop(`${where}: "${text}" is no date. Write it like 2027-01-04.`);
};

const weeksIn = (line) => Number(line.match(/\bevery (\d+) weeks\b/i)?.[1] ?? 0);

function readDetails() {
  return Object.fromEntries(linesOf("my-details.txt").filter((line) => line.includes(":")).map((line) => {
    const colon = line.indexOf(":");
    return [line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()];
  }));
}

/** heading in small letters -> { heading, months: how long ago the last word may be, weeks: after how many it is their turn again, people, silent: who said stop, open: no name is written under any heading yet } */
function readPeople() {
  const groups = new Map();
  let group;
  for (const line of linesOf("people.txt")) {
    if (line.endsWith(":")) {
      const heading = line.slice(0, -1).split(",")[0].trim();
      group = { heading, months: Number(line.match(/(\d+) months/i)?.[1] ?? Infinity), weeks: weeksIn(line), people: [], silent: [], open: false };
      groups.set(heading.toLowerCase(), group);
      continue;
    }
    if (!group) stop(`people.txt: "${line}" stands above the first heading. A heading ends with a colon.`);
    const [name, ...rest] = line.split(/[,;\t]/).map((part) => part.trim());
    const day = rest.find((part) => /^\d{4}-\d\d-\d\d$/.test(part));
    group.people.push({
      name: name.replace(/\s+stop$/i, ""),
      email: rest.find((part) => part.includes("@")) ?? "",
      phone: rest.find((part) => /^\+?[\d ()./-]+$/.test(part) && !/^\d{4}-\d\d?(-\d\d?)?$/.test(part) && part.replace(/\D/g, "").length > 6) ?? "",
      day: day ? readDay(day, `people.txt, "${name}"`) : "",
      month: day?.slice(0, 7) ?? rest.find((part) => /^\d{4}-(0[1-9]|1[0-2])$/.test(part)) ?? "",
      weeks: weeksIn(line) || group.weeks,
      stop: /(^|[\s,;])stop\s*([,;]|$)/i.test(line),
    });
  }
  const all = [...groups.values()].flatMap(({ people }) => people);
  const low = (text) => text.toLowerCase();
  for (const person of all) {
    // The name alone, so that an email added later does not make a new person of them. Two people with one name keep their email in it.
    const twin = all.some((other) => low(other.name) === low(person.name) && other.email && person.email && low(other.email) !== low(person.email));
    person.id = createHash("sha256").update(low(person.name) + (twin ? `|${low(person.email)}` : "")).digest("hex").slice(0, 12);
  }
  const stopped = new Set(all.filter((person) => person.stop).map((person) => person.id));
  for (const each of groups.values()) {
    const once = each.people.filter(({ id }, i, list) => list.findIndex((other) => other.id === id) === i);
    each.people = once.filter(({ id }) => !stopped.has(id));
    each.silent = once.filter(({ id }) => stopped.has(id)).map(({ name }) => name);
    each.open = !all.length;
  }
  return groups;
}

function readMessages(groups, details) {
  const messages = read("messages.md").split(/^## /m).slice(1).map((part) => {
    const [title, ...lines] = part.split("\n");
    const name = title.trim();
    const wrong = (text) => stop(`messages.md, "${name}": ${text}`);
    const gap = lines.findIndex((line) => !line.trim());
    const head = Object.fromEntries(lines.slice(0, gap < 0 ? lines.length : gap).map((line) => {
      const colon = line.indexOf(":"), field = line.slice(0, colon).trim().toLowerCase();
      return FIELDS.includes(field) ? [field, line.slice(colon + 1).trim()] : wrong(`I do not know the line "${line}". Known are ${FIELDS.join(", ")}, right under the heading, then an empty line, then the text.`);
    }));
    const body = gap < 0 ? "" : lines.slice(gap).join("\n").trim();
    if (!head.to || !head.subject || !body) wrong("it needs to:, subject:, an empty line and a text.");
    const whole = /^all /i.test(head.to), due = /^due /i.test(head.to), group = head.to.replace(/^(all|due) /i, "").toLowerCase();
    if (!groups.has(group)) wrong(`people.txt has no heading "${group}". It has: ${[...groups.keys()].join(", ")}.`);
    const [from, until] = head.use ? head.use.split(" to ").map((day) => readDay(day.trim(), `messages.md, "${name}"`)) : [];
    if (head.use && !until) wrong('write use: like "2027-01-04 to 2027-01-22".');
    if (whole && body.includes("{name}")) wrong("it goes to all of them, so it cannot use {name}.");
    if (due && !groups.get(group).weeks) wrong(`people.txt does not say after how many weeks it is their turn. Write the heading like "${groups.get(group).heading}, every 6 weeks:".`);
    if (due && /\[[^\]]+\]/.test(body)) wrong("it goes out with one press, so it cannot have a line in [square brackets].");
    let leftOut = "";
    const countries = head.country?.toLowerCase().split(",").map((country) => country.trim());
    if (countries && !countries.includes((details.country ?? "").toLowerCase())) leftOut = `it is for ${head.country}, and my-details.txt says ${details.country || "no country"}`;
    const text = body.replace(/\{([^}]+)\}/g, (hole, label) => {
      const key = label.toLowerCase();
      if (key === "name") return hole;
      if (!(key in details)) wrong(`my-details.txt has no line "${label}".`);
      if (!details[key] || details[key] === "-") leftOut ||= `"${label}" is empty in my-details.txt`;
      return details[key];
    });
    if (due) for (const label of ["your name", "business", "address"]) if (!details[label]) leftOut ||= `"${label}" is empty in my-details.txt`;
    return { name, group, whole, due, from, until, topic: head.topic ?? name, claim: head.true ?? "", subject: head.subject, text, leftOut };
  });
  const twice = messages.find((message, i) => messages.findIndex(({ name }) => name === message.name) !== i);
  if (twice) stop(`messages.md has two messages called "${twice.name}".`);
  return messages.length ? messages : stop('messages.md has no message. Each begins with a line "## Its name".');
}

/** The people of a group who may hear from the owner in that week. */
const inTime = ({ months, people }, week) => people.filter(({ month }) => {
  if (months === Infinity) return true;
  const ago = (Number(week.slice(0, 4)) - Number(month.slice(0, 4))) * 12 + Number(week.slice(5, 7)) - Number(month.slice(5));
  return month && ago <= months;
});

/** Not outside its dates, and not left out. */
const usable = (message, week) => !message.leftOut && (!message.from || (week >= message.from && plus(week, 4) <= message.until));
const turnOf = ({ day, weeks }) => plus(day, weeks * 7);
const once = ({ to, day }) => `${to}|${day}`;

/** The past weeks as they were, then each coming week: everybody whose turn it is, and the best message that has somebody, or none. */
function plan(messages, groups, past, first) {
  const asked = new Set(), wrote = new Map(), times = new Map(), rows = [];
  let groupBefore = "";
  const add = (row) => {
    rows.push(row);
    if (row.answer !== "later") for (const one of row.due ?? []) {
      asked.add(once(one));
      times.set(one.to, (times.get(one.to) ?? 0) + 1);
    }
    if (!row.message || row.answer === "later") return;
    asked.add(`${row.topic}|${row.to}`);
    times.set(row.message, (times.get(row.message) ?? 0) + 1);
    groupBefore = row.group;
    if (row.answer !== "skip") wrote.set(row.to === "all" ? row.group : row.to, row.week);
  };
  const sinceWhole = (group, week, never) => wrote.has(group) ? daysBetween(wrote.get(group), week) : never;
  // Once for every visit, each time with the next wording.
  const dueIn = (week) => [...groups].flatMap(([key, group]) => {
    const words = messages.filter((message) => message.due && message.group === key && usable(message, week));
    return !words.length ? [] : inTime(group, week).filter((person) => person.day && turnOf(person) <= plus(week, 6) && !asked.has(once({ to: person.id, day: person.day })))
      .map((person) => ({ to: person.id, day: person.day, message: words[(times.get(person.id) ?? 0) % words.length].name, group: key, turn: turnOf(person) }));
  }).sort((a, b) => a.turn.localeCompare(b.turn)).slice(0, DUE_A_WEEK).map(({ turn, ...one }) => one);
  const receivers = (message, week, due) => {
    if (message.due || !usable(message, week)) return [];
    const group = groups.get(message.group), people = inTime(group, week);
    const to = !group.open && !people.length ? []
      : message.whole ? (message.until || sinceWhole(message.group, week, Infinity) >= GROUP_REST_DAYS ? ["all"] : [])
      : group.open ? ["anyone"]
      : people.map(({ id }) => id).filter((id) => !due.some(({ to }) => to === id) && (!wrote.has(id) || daysBetween(wrote.get(id), week) >= REST_DAYS))
        .sort((a, b) => (wrote.get(a) ?? "").localeCompare(wrote.get(b) ?? ""));
    return to.filter((one) => !asked.has(`${message.topic}|${one}`));
  };
  const choose = (week, due) => {
    const options = messages.flatMap((message, place) => {
      const [to] = receivers(message, week, due);
      if (!to) return [];
      const used = times.get(message.name) ?? 0;
      const rank = [
        message.until && !used ? message.until : "9999", // what has a date, the nearest end first
        // A whole group hears something every four weeks. In between, one person at a time.
        message.whole ? (sinceWhole(message.group, week, daysBetween(start, week)) >= GROUP_REST_DAYS ? 0 : 2) : 1,
        used, Number(message.group === groupBefore), place,
      ];
      return [{ message, to, rank }];
    });
    options.sort((a, b) => { const i = a.rank.findIndex((value, n) => value !== b.rank[n]); return a.rank[i] < b.rank[i] ? -1 : 1; });
    return options[0];
  };
  const start = past[0]?.week ?? first;
  past.filter(({ week }) => week < first).forEach(add);
  for (let week = first; week < plus(first, WEEKS * 7); week = plus(week, 7)) {
    const kept = past.find((row) => row.week === week);
    const group = kept?.message && groups.get(kept.group);
    const stands = kept?.answer || (group && messages.some(({ name, leftOut }) => name === kept.message && !leftOut)
      && (kept.to === "all" || (group.open ? kept.to === "anyone" : group.people.some(({ id }) => id === kept.to))));
    const due = kept?.answer ? kept.due ?? [] : dueIn(week);
    const best = stands ? null : choose(week, due);
    const { due: _, ...row } = stands ? kept : best ? { week, message: best.message.name, topic: best.message.topic, group: best.message.group, to: best.to } : { week };
    add(due.length ? { ...row, due } : row);
  }
  while (rows.length && !rows.at(-1).message && !rows.at(-1).due) rows.pop();
  return rows;
}

function pageData(rows, messages, groups, details) {
  const value = (label) => details[label] || `{${label}}`;
  const who = ["your name", "business", "address"].map(value).filter((line) => line !== "-");
  const signed = (last, between, gap) => [who.join(between), details[last]].filter((part) => part && part !== "-").join(gap);
  const letter = signed("last line", "\n", "\n\n"), short = signed("last line in a text", ", ", "\n");
  const written = (message, person, phone) => `${person ? message.text.replaceAll("{name}", () => person.name) : message.text}\n\n${phone ? short : letter}`;
  return rows.map(({ week, message: name, to, due = [] }) => {
    const turns = due.flatMap((one) => {
      const message = messages.find((other) => other.name === one.message), person = groups.get(one.group)?.people.find(({ id }) => id === one.to);
      return message && person ? [{ person: person.name, phone: person.phone, emails: person.phone ? [] : [person.email].filter(Boolean), subject: message.subject, text: written(message, person, person.phone) }] : [];
    });
    const row = turns.length ? { week, due: turns } : { week };
    const message = messages.find((one) => one.name === name);
    if (!message) return row;
    const group = groups.get(message.group), person = inTime(group, week).find(({ id }) => id === to);
    const people = to === "all" ? inTime(group, week).filter(({ id }) => !due.some((one) => one.to === id)) : person ? [person] : [];
    const phone = person && !person.email ? person.phone : "";
    return {
      ...row, name, group: group.heading, whole: to === "all", person: person?.name ?? "", claim: message.claim, subject: message.subject, phone,
      emails: people.map(({ email }) => email).filter(Boolean),
      without: to === "all" ? people.filter(({ email }) => !email).map(({ name }) => name) : [],
      text: written(message, person, phone),
    };
  });
}

/** One reminder each Monday at nine by the clock of the owner, until the page says that the messages are used up. */
function reminder(first, last) {
  const clean = (text) => text.replace(/[\\;,]/g, "\\$&");
  const fold = (line) => {
    const out = [""];
    for (const letter of line) Buffer.byteLength(out.at(-1) + letter) > 74 ? out.push(` ${letter}`) : (out[out.length - 1] += letter);
    return out.join("\r\n");
  };
  const day = (text) => text.replaceAll("-", "");
  return `${[
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//marketing-cli//weekly message//EN", "BEGIN:VEVENT",
    `UID:${createHash("sha256").update(HERE).digest("hex").slice(0, 16)}@weekly-message`, `DTSTAMP:${day(first)}T000000Z`,
    `DTSTART:${day(first)}T090000`, "DURATION:PT10M", `RRULE:FREQ=WEEKLY;UNTIL=${day(plus(last, 7))}T090000`,
    "SUMMARY:One message", `DESCRIPTION:${clean(`Open ${at("this-week.html")}`)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:One message", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR",
  ].map(fold).join("\r\n")}\r\n`;
}

const receiver = (row) => row.person ? `${row.person} (${row.group})` : `${row.whole ? "everybody" : "somebody"} under "${row.group}"`;

/** What the agent reads: this week in full, then how long it lasts and what is missing. */
function report(rows, all, messages, groups, first, tried) {
  const ready = rows.filter(({ name, due }) => name || due), empty = rows.filter((row) => !ready.includes(row));
  const out = [ready.length
    ? `Weeks with a message: ${ready.length}, from ${ready[0].week} to ${ready.at(-1).week}. Empty weeks between them: ${empty.length || "none"}.`
    : "No week has a message."];
  if (ready.length) out.push("", ...rows.map((row) => `${row.week}  ${[row.name && `${receiver(row)}  "${row.name}"`, row.due && `their turn: ${row.due.map(({ person }) => person).join(", ")}`].filter(Boolean).join("  +  ") || "-"}`));
  const notes = messages.filter(({ name, due, leftOut }) => !(due && !leftOut) && !all.some((row) => row.message === name)).map(({ name, group, leftOut, until }) => {
    const { heading, people, open } = groups.get(group);
    return `"${name}" is never used: ${leftOut || (!open && !people.length ? `nobody stands under "${heading}"` : until ? "no free Monday to Friday between its dates" : "everybody there gets something else")}.`;
  });
  for (const [key, { heading, months, weeks, people, silent }] of groups) {
    if (weeks && !messages.some(({ due, group }) => due && group === key)) notes.push(`Nobody under "${heading}" hears that it is their turn: messages.md has no message with "to: due ${key}".`);
    else if (weeks && tried) {
      const usual = Math.ceil(people.length / weeks);
      notes.push(`"${heading}": the turn of about ${usual} in a usual week, if their days are kept up${usual > DUE_A_WEEK ? `. The page shows ${DUE_A_WEEK} a week, so many are asked late` : ""}. The weeks above are without them.`);
    } else if (weeks) {
      const told = people.filter(({ id, day }) => day && all.some((row) => row.week < first && row.answer !== "later" && row.due?.some((one) => once(one) === once({ to: id, day }))));
      if (told.length) notes.push(`They were told and still have the old day: ${told.map(({ name, day }) => `${name} (${day})`).join(", ")}. Who came or booked? Write the new day into people.txt. Without it nobody is asked again.`);
      for (const { name, day } of people) if (!day) notes.push(`${name} (${heading}) is never told that it is their turn: the day of the last visit is missing, such as 2026-11-23.`);
    }
    for (const person of silent) notes.push(`${person} (${heading}) gets nothing: their line says stop.`);
    if (months !== Infinity) for (const person of people) if (!person.month) notes.push(`${person.name} (${heading}) gets nothing: the month you last spoke is missing, such as 2026-05.`);
  }
  return [...out, ...(notes.length ? ["", ...notes] : [])].join("\n");
}

function main(args) {
  const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1] ?? stop(`${name} needs a value.`); };
  const now = new Date();
  const today = readDay(option("--date") ?? plus(now.toISOString(), -now.getTimezoneOffset() / 1440), "--date");
  const tried = option("--try");
  const [answer, ...weeks] = args;
  if (answer && !["sent", "skip", "later"].includes(answer)) stop(`I do not know "${answer}". Use sent, skip or later, or nothing.`);

  const details = readDetails(), groups = readPeople();
  if (tried) {
    const counts = tried.split(",").map(Number);
    for (const label in details) if (label !== "country") details[label] ||= "filled in";
    if (counts.length !== groups.size || counts.some((n) => !Number.isInteger(n) || n < 0)) stop(`--try needs a number for each heading: ${[...groups.keys()].join(", ")}.`);
    [...groups.values()].forEach((group, g) => {
      group.open = false;
      group.people = Array.from({ length: counts[g] }, (_, n) => ({ id: `${g}-${n}`, name: `Name ${n + 1}`, email: "", phone: "", day: "", month: today.slice(0, 7) }));
    });
  }
  const messages = readMessages(groups, details);
  let past = [];
  if (!tried && existsSync(at("plan.json"))) {
    try { past = JSON.parse(read("plan.json")); } catch { stop("plan.json cannot be read. Without it the same person could be asked twice. Bring back an older copy, or delete it to begin again."); }
  }
  const monday = mondayOf(today), begin = !tried && details["first week"] ? mondayOf(readDay(details["first week"], "my-details.txt, First week")) : monday;
  if (answer) for (const week of weeks.length ? weeks : [monday]) {
    const row = past.find((one) => one.week === week && (one.message || one.due));
    if (!row || week > monday) stop(`There was no message in the week of ${week}. Name its Monday, such as ${monday}.`);
    row.answer = answer;
  }
  const first = begin > monday ? begin : monday;
  const all = plan(messages, groups, past.filter(({ week }) => week <= monday), first);
  const rows = pageData(all.filter(({ week }) => week >= first), messages, groups, details);
  const lines = [report(rows, all, messages, groups, first, tried)];

  if (!tried) {
    const last = rows.at(-1)?.week ?? first;
    const page = read("page.html").replace("/*WEEKS*/[]", () => JSON.stringify(rows).replaceAll("<", "\\u003c"));
    save("plan.json", `[\n${all.map((row) => `  ${JSON.stringify(row)}`).join(",\n")}\n]\n`);
    save("this-week.html", page);
    save("reminder.ics", reminder(first, last));
    if (!existsSync(at(".gitignore"))) save(".gitignore", "people.txt\nmy-details.txt\nthis-week.html\nreminder.ics\n"); // names and addresses stay out of a repository
    const before = all.find(({ week }) => week === plus(monday, -7));
    if ((before?.message || before?.due) && !before.answer) lines.unshift(`Last week ${before.message ? `"${before.message}" ` : ""}had no answer. Did it go out? node weekly.mjs sent|skip|later ${before.week}`, "");
    const now = rows[0];
    if (now?.name) lines.unshift(`Week of ${first}, for ${receiver(now)}${[...now.emails, now.phone].filter(Boolean).map((to) => `, ${to}`).join("")}`, ...(now.phone ? [] : [`Subject: ${now.subject}`]), "", now.text, "", "---", "");
    if (now?.due) lines.unshift(`Week of ${first}, whose turn it is: ${now.due.length}`, "", ...now.due.flatMap(({ person, phone, emails, text }) => [`To ${[person, phone, ...emails].filter(Boolean).join(", ")}:`, text, ""]), "---", "");
  }
  console.log(lines.join("\n"));
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
