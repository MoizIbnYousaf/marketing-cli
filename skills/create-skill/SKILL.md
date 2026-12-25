---
name: create-skill
description: "Turn a marketing job you keep repeating into a skill of your own, or add one to marketing-cli: write it, register it, and test it with an agent that has never seen it. Use for: make a skill for this, save how we do this, extend the playbook. Answers: should this become a skill or stay a one-off prompt? For running a job on a schedule, see marketing-loops. Not for general software coding skills."
allowed-tools: []
---

# Create a marketing skill

A skill is a page that lets an agent do a job well without the person who knows how. It earns its place when the agent does better work with it than without it. Otherwise it costs attention in every session.

## 1. Does it deserve to exist?

Look at what is there before you ask anything: `mktg route "<the job in their words>" --json` and `mktg list --json`.

| What you find | Do |
|---|---|
| A skill does this already | Use it, and say which |
| A skill does nearly this | Extend that one: read all of it, change the part that is missing |
| The job comes back, and you get a detail wrong each time | Make the skill |
| It was needed once, or any good agent does it right from one sentence | No skill. Say so |

A skill that only names other skills in order is worth it from three on. `cmo` hands work from one skill to the next. Skills pass files on and never call each other.

## 2. Get the job out of their head

When the job was just done in this conversation, take the steps, the corrections and the final file from there, and ask only for what is missing. Otherwise ask, one at a time, and stop when it is clear:

1. What do they say when they need this? Their own words become the triggers.
2. What is in their hands at the end? A file, a post, a decision?
3. Where does it go wrong when somebody else does it? That is the heart of the skill.
4. What does a good one look like? Ask for a real one.

## 3. Write it

Start from [templates/marketing-skill.md](templates/marketing-skill.md).

- **The description decides whether the skill is ever used.** Say what it does and when, in the words people type, with the question it answers and what belongs to a neighbour ("For X, see `other-skill`"). At most 500 characters.
- **The body is the job in order.** Give each decision with its reason: an agent that knows why can handle the case you did not think of. Show one finished output.
- **Leave out what any good model knows.** Delete a line, and ask whether the result would get worse. If not, it stays out.
- **Brand files make it better and are never required.** Say what to do without them. An agent in a new project must not stop there.
- **Under 8,000 bytes.** What is needed only sometimes goes to `references/`, with a line that says when to read it.
- **Nothing goes out, costs money or changes something for others without a yes.**
- Say "ask the person", not the name of one app's question tool, and link only to files inside the skill's folder.

## 4. Put it in place and check it

Which of the two is it?

**For their own project.** Put the folder where their agent app loads project skills (Claude Code: `.claude/skills/<name>/`), with `triggers:` in the frontmatter. Then:

```bash
mktg skill validate <folder> --json     # "errors" says what is wrong, and the command ends with 4
mktg skill evaluate <folder> --json     # overlap.bySkill: who else answers to these words
mktg skill register <folder> --json     # writes skills-manifest.json in the project
mktg route "<one of the triggers>" --json   # the new skill must stand first in "candidates"
```

After that `mktg run <name>` opens it too. Commit `skills-manifest.json` together with the folder. `mktg skill unregister <name> --confirm` takes it out again, and a folder that moved is registered again.

**For marketing-cli itself.** [workflows/create-new-skill.md](workflows/create-new-skill.md) has the fields of the manifest and the checks of the repository.

## 5. Let a newcomer try it

Validation shows that a skill loads. Only a run shows that it works, and you cannot judge that yourself, because you know what you meant.

1. Start a new agent in an empty folder of its own. Give it the skill and one real job in a person's words. Leave out this conversation and any hint. Tell it that nothing goes out and nothing is paid, and to note every place where it stopped, guessed or would have asked.
2. Each of those places is a gap in the text, and so is each mistake in the result. Repair the text. Do not repair the agent's result, or the next one makes the same mistake.
3. Run it once more with another new agent and the same job.
4. Tell the person in two lines what each run did, failures included.

When your app cannot start another agent, open a new session, paste the skill and the job there, and say that you did it this way. Without either, say that nobody has tried it yet.

**An example (invented).** Harbor Coffee asks for a skill for its Saturday market stall. First run: the agent wrote a price list with invented prices, because the page said "make the price list" and not where prices come from. The page now says "take the prices from the shop's own list, and ask when it is missing". Second run: it asked for the list, and the sign, the list and the post matched it.

## Anti-Patterns

| Mistake | What happens |
|---|---|
| A description that says what it is, not when it is needed | No agent ever opens it |
| Two skills that answer to the same words | Which one runs is luck |
| It stops when a brand file is missing | It fails in new projects, where help is needed most |
| Rules in capitals with no reason | The agent follows them where they do not fit |
| "It validates" reported as "it works" | The first real user finds the gap |
