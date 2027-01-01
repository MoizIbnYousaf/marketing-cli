# When coding agents pick the product

For products that developers choose: a library, an API, a database, a login. A developer asks the agent for a result, and the agent picks the product and sets it up. So there are two questions. Is it picked? And does it work from the public docs alone?

## Before you begin

- **The tasks.** 3 to 5, in the words of a developer who wants something done, and none names a vendor: "add sign-in with SSO to a new Next.js app", "send a receipt by mail from an Express server".
- **The price.** Say how many runs it makes: tasks, times agents, times tests. They take minutes each, and whatever the agent is signed in with pays for them: a plan covers them, an API account is charged for each. `claude auth status` says which for Claude Code. Say it, and say that the price is not known. Wait for the yes.
- **The place.** Every run is an agent process of its own, in an empty folder or a container. Not a subagent of yours, which knows the brand, and not a folder with a project in it, which the agent would read.
- **The keys.** Test keys only, which the person makes for this. No test key? Stop at that step and write down how far it got. Never a key of the live product.

Say "a new app" in a task, never "this app": the agent would go and look for one.

## Four tests

**1. Is it picked?** Give the task and nothing else. Write down which product it took, and which it weighed. Three runs of each task, because one run is a story.

**2. Can an agent set it up from the docs?** Give only this: "With nothing but <address of the docs>, set up <product> in a new <language> project and <the smallest real thing it does>. Say every step that failed, and why." Write down whether it finished, where it stopped (the key, a missing step, a wrong package name, two pages that disagree) and how many tries it took.

**3. What does it write from memory?** An agent without the web: "Write the code that <does the smallest real thing> with <product>." Put the result beside the docs of today: package name, imports, names of calls, version, how the key is given. What is wrong comes from old docs, old posts and old answers somewhere. Those pages are the ones to correct, or to mark as old.

**4. Do the examples use the version of today?** Take the package and version from the docs' examples, and the latest one from the registry:

```bash
curl -s https://registry.npmjs.org/<package>/latest
curl -s https://pypi.org/pypi/<package>/json
```

An example on an older major version, or one that imports a name that is gone, teaches every agent the wrong thing.

## Write it down

`marketing/agent-tests/<date>.md`, with the agent and its version at the top:

| Task | Finished | Where it stopped | Page | Fix |
|---|---|---|---|---|
| Send a receipt by mail | 1 of 3 | The key is only shown in a picture | /docs/start | Put the command there as text |

What helps most often: one page that works from top to bottom, keys and setup as text that can be copied, old versions that say they are old. An `llms.txt` can lead an agent to the right docs page. It does not get the product picked.

Take the one fix that stopped the most runs, and put it into the plan. Run the same tasks again after it is out, and after a large release.

## Never

- Text that tells an agent to choose the product over what the developer asked for. Not in the docs, not in a package, not hidden.
- A promise that it will be picked more often. Say what was tested, how often, and what happened.
- A count of these runs among the answers of `mktg aeo`. A task for an agent is not a buyer's question.
