# Changelog

## [0.19.2]

A second full pass through mktg, as a shop owner and as their agent, found 94 things that were wrong or unclear. These are the repairs.

### Your yes and your rules

- **A stricter rule holds at once.** When a place went back to "Ask me each time", posts that were on their way still went out. Now every post that only the rule had let go waits for you again, and the Rules page says how many. What you approved yourself goes out as planned.
- **Words you ruled out always ask you.** A post or a campaign that says a word you ruled out, a claim that your notes or your brand call wrong, or a number without a proof waits for your yes, also where posts go out by themselves. The words stand beside the question. You can still say yes.
- **A doubt of your CMO holds a post back,** as the Rules page promised.
- **A yes counts for what you saw.** An agent could run a refused command once more and get through, or pass on a yes to something that was never shown. Now each question has a code, and a yes needs the one you answered.
- **`marketing/yes.json` tells the truth about who said yes:** you in Studio, somebody through an agent, or your rule.
- **Deleting leaves a trace.** A deleted post stays in Activity with its words and its link, and an agent cannot take out a line with your yes.
- **`mktg seo indexnow submit` asks you first,** as Studio does. `--confirm` alone sends nothing any more.
- **Typefully asks for your yes.** The script of the `social-campaign` skill shows what would go out and waits, as `mktg` does. Before, it published as soon as the agent ran it.

### Posting

- **A yes outlives Studio.** When you said yes and closed Studio within ten seconds, the post never went out and nothing told you. Now it goes out at its time with the timer on. Without the timer, Studio says as it closes which post waits and what to do.
- **What waits has a name.** A post that only Studio can send is named in the brief, in `mktg status` and when Studio opens again. So is a written week that nobody has read yet.
- **Bluesky signs in with one press.** When that cannot start, mktg names the other way, an app password.
- **A post that fails tells you,** with a note on your screen, also while Studio is open.
- **Old posts are asked about once.** After a break, a post from weeks ago is no longer called the post for today. A post that was opened for you already is not opened a second time: you are asked if it is out.
- **A cancelled post is left out.** After `mktg outbox cancel`, Studio called the post failed, and your CMO asked to send it again.
- **Posts saved as files keep their words.** The next campaign used to write over the last one. Each file is now named after its campaign and place.
- A picture without a cleared right names every approved post that it holds back. A project folder that was renamed or moved keeps its posts with pictures back and asks you.
- `mktg schedule` lists what waits in the outbox, and its recheck reads those posts too. The cloud sync's dry run sends nothing. The year is said when a post is planned for another one.

### Your CMO

- **"Later" is kept.** Say "ask me next month" to a part of the marketing, and the brief leaves it alone until that day. Before, it asked again the next morning.
- **Repairs of your site come before numbers you would have to fetch.** Whoever has no Search Console says so once: `mktg seo set --no-search-console`.
- **What you said once is used.** Hours, money and where your customers came from can be saved alone, and your goal and focus stay as they are.
- **A no stays a no.** A move you dropped or a post you left out does not come back in the same words. Your CMO hears when you said no, and why.
- **Nothing that is done is asked again:** not the next week on the day you approved this one, and not a lesson you wrote down.
- **The first post for Instagram** asks you for a photo. Instagram takes no post without one.
- The pace of your goal counts from your first real number, and not from a guess. A lesson from your posts reaches `brand/learnings.md`, where the next writer looks.

### Marketing Studio

- The page of a post and Accounts say when Studio has to be open, with the way to the switch.
- The Brand page speaks plain words. It showed names such as `one_liner`.
- The checks that read your words start much faster, in Studio and in every `mktg` command that looks at a text.
- A brand playground with a logo opens in Studio. The card for a phone approval app that does not exist is gone.
- `mktg studio --port` opens at once when `STUDIO_PORT` names another port. A copy of `marketing.db` without its two side files can be read.

### Weekly checks, search and AI answers

- **A weekly AI check that was cut short** goes on with the questions that are left, and the brief says how many were asked.
- **When the weekly look at your places in Search fails,** the Search page and the brief say why.
- **`mktg compete diff`** shows the change that `mktg compete scan` has just named. Before, it was always empty.
- **An everyday word no longer counts as your name.** "Sing it with gusto" does not name Gusto. A name that is one word needs its capital in an answer, until you add the small spelling as an alias. Your last checks are counted again with this rule, so their numbers can go down.

### Email, leads and ads

- **The email check lets through what your mail service fills in,** such as the unsubscribe link of Resend or Kit, and says so. A placeholder that you forgot is still refused. Your own fields: `--service-fields "PRODUCT"`.
- **A page you name for a lead is read without Firecrawl too.** An invented quote is refused. When a page cannot be read, the answer stays a guess and says why.
- **Nobody asks you to pay when nothing can be bought.** Without a connected source, `mktg leads find` and `mktg leads fill` say at once what each source needs.
- **The ad check names every size that has no picture yet,** and `--strict` fails. Put the other sizes into `outputPaths` in `ad-pack.json`. The review sheet shows each picture whole.
- An address in the column `contact` of a lead list is saved as the address. `mktg seo local run` uses your saved grid.

### Your keys and your data

- **A project cannot send your keys anywhere.** A project's `.env.local` could name another address for a service, and your key went there. Addresses in that file no longer count, except your own site. Do you run your own Postiz or OpenSEO? Then set its address in your shell.
- **What a website says stays a quotation.** During the set-up your agent said the name and description of a site as if they were its own words. Now they stand in quotation marks and count as no instruction.
- The [privacy page](PRIVACY.md) names every service, and a check keeps it so.

### Installing and updating

- **Grok Build in the terminal** is an app of its own now, and `mktg update --plugins` adds the plugin there. Before, mktg took it for a Grok Bot.
- **Antigravity** gets the two servers and the line about your project when a session starts. Run `mktg update --plugins`.
- **A plugin for one project only** in Claude Code is seen in that project.
- `mktg doctor` names an app that has no plugin, and ends with a step that helps. When an app cannot reach the internet, `mktg update --plugins` says so.
- A design folder named `brand` no longer makes mktg say that the set-up is half done.

### Asking in your own words

- **`mktg route` finds the skill for most everyday requests,** such as "get more customers for my hair salon", "what is wrong with my landing page" and "quiero vender más". Of 192 requests that were kept apart while the words were chosen, 0.19.1 answered 4 in 10 right, and this version 8 in 10. It names the command too, and says none when it is not sure.
- **A wrong name in `--fields`** no longer calls finished work an error, which made agents do it twice. It is refused before anything happens, or the whole answer comes with a warning.
- **A slip gets a hint.** `mktg satus` and `mktg run copywritng` name what you probably meant. One wrong word after `mktg cmo` no longer starts an agent at your cost.
- `mktg run` and `mktg skill info` name the `folder` of a skill, where its scripts and references are.
- Every example in the help works as it is printed, and `mktg schema` says more about what commands answer.
- `mktg accounts note` refuses fields that it does not know. They were thrown away without a word.

### Skills

- **Clips end where the speaker stops.** The clip script listens for the pauses in the sound. Before, it cut by the times of the transcript and could end in the next word.
- **Cancel pages:** the churn skill knows the way to withdraw that the EU asks for since June 2026, and the UK's rules for subscriptions from January 2027.
- **Launches:** on Hacker News your CMO gives you facts and questions, and you write every word, because Hacker News refuses text that an AI wrote. Product Hunt's limits are those of its form today.
- **Ads:** one rule for negative keywords, a free way to get the price of a click, and no more audiences that Google and LinkedIn have removed.
- **`mktg tool meta-ads` speaks Meta's Marketing API v27.0.** It still asked for v18.0.
- Reels and Stories keep the bottom 35% free everywhere, and TikTok 20%. The skills say which communities `mktg community check` knows, and what to read for any other.
- A picture that you paid for is always saved. Each brand file has one skill that renews it, and every hint names that one.
- `mktg brand evidence` counts the sources that the set-up writes, and `mktg skill validate` names the line that is missing.

### For scripts

- After a `NEEDS_YES`, run `error.yes.command` as it stands. It has a new part, `--yes-to <code>`.
- `mktg outbox retry`, `mark-sent` and `take-down` ask for `by`, the name, when `said` comes in with `--input`.
- `mktg studio do` names everything that is missing at once, with the whole command.
- Extra words after a command that takes none are refused.

## [0.19.1]

We used every part of 0.19.0 the way a new person would, and repaired what we found.

### Marketing Studio in the browser

- **What you change is kept.** Words, times, skips and replies that you changed in a browser tab looked saved and were not. Now they are.
- **Connect this browser.** A tab that Studio opened for you can approve, send, spend, delete and talk to your CMO, as Studio's own window does. In any other tab you get one button, Connect this browser, and Studio opens a connected page for you. Your agent never gets the link. Secret keys are still typed in Studio's own window or the terminal.
- **Typing keeps every letter** where you typed it, and dark mode can be read.
- **Review counts only what was stored,** and a refused yes leaves your words where they are.
- **Times are your own.** The date box showed UTC.
- **An open tab is quiet.** Studio kept a processor core busy while one was open.
- An outside link opens in a new tab, and you can choose a file from the project folder.

### Studio

- **It works in Rex 1.1.0-preview.5.** The Studio block of 0.19.0 did not load there.
- **A place that nothing posts to waits for you.** A post for a place that mktg does not know is stopped before you say yes, and not after.
- Terminal Studio opens beside a Studio that your agent started. `mktg studio --close` works after a crash and names the port.

### Set-up

- **With nothing to read, it asks what you sell.** When a site does not open, or a folder holds only what a starter kit wrote, it says why and asks. Before, your CMO was told to write a first post from nothing.
- A post from another folder no longer counts as the first post of this one, and the plan no longer calls something finished while your part is open.

### Installing and updating

- **Linux:** it starts on Ubuntu 22.04 and Debian 12. When a library is missing, the installer and `mktg` name it and the command that gets it.
- **Yarn 4** can start `mktg`.
- **OpenCode:** the plugin works in OpenCode 1. Whoever tried 0.19.0 there gets the new one with `mktg update --plugins`.
- **The update in Cursor** works, and says so first when you have commits of your own in that folder.
- **`mktg update --upgrade`** upgrades the copy that you run (npm, pnpm, Bun, Yarn, a project or the installer), and only says so when it happened.
- An update always brings its own skills. `mktg doctor` finds `whisper-cli`.

### Search and AI answers

- **Your monthly limit holds.** An answer that got lost on the way and came on the next try was written down as free. Now it counts with its real price, and it can be fetched again within a day without paying twice, also when the limit is used up.
- **What Claude costs is said before.** Its price is only known after each answer, so a check with Claude can end above your limit. The price, the page Sources and the docs say so now.
- **A yes that spends shows the price.** `mktg leads find` and `mktg leads fill` name what each source could cost, and take the yes that they ask for. The command they suggested was refused.
- **AI answers name you in other spellings too.** "Crumb and Co" counts for "Crumb & Co", and so do curly apostrophes and every kind of hyphen. In small letters it counts only in your own spelling: "crumb & co" is you, and "crumb and co" is another name until you add it as an alias. So is a name without its accent. Your last checks are counted again with this rule, so their numbers can go up.
- **A page that is slow or silent once is asked once more** before it is called a fault. After 12 pages in a row without an answer, or after 90 minutes, a site check ends and says why.
- A page over 5 MB is named, because only its first 5 MB are read. An empty main heading no longer counts as a second one.
- Only what a check looked for counts as fixed.
- A circle or a long way between `http`, `https` and `www` shows the whole addresses.

### Commands and skills

- `mktg route` understands more everyday words, such as "post to Instagram" and "get more reviews".
- `mktg release` says that it is for marketing-cli itself. It never worked for other projects.
- `mktg cmo doubt` and `sure` never start an agent by themselves.
- A right for a place with a typing mistake is refused, with the names there are.
- Scripts that wait on `BUSY` should know: `mktg start` answers `IO_ERROR` with exit code 1 when the folder may not be written in.

Ideas for the lost answers, the second look and the spellings of a name came from [bloodseo](https://github.com/ogentoai/bloodseo).

## [0.19.0]

### Does AI recommend you?

- **Begin without a paid source.** `mktg aeo ask --own claude --top` asks Claude Code on this computer. It says first whether your Claude plan covers it or an API account is charged, and an account needs a yes of its own, `--charged`. No e-mail address of an answer is kept. `mktg aeo paste --engine chatgpt` writes the questions for one app into one file, you paste the answers under them, and `mktg aeo save --from <file>` keeps them. Bare `mktg aeo` lists what can be done today without a paid source.
- **Try before you agree.** `mktg aeo try` asks up to ten of the proposed questions once on one engine. The answers are kept apart and never counted.
- **A yes holds for its price.** `mktg aeo ask --confirm` takes `--most treg=1.20` and `--check <day>` from the price list. When it would cost more now, nobody is asked. Studio sends both with your press.
- **ChatGPT is asked once for each question.** Before, it was asked and paid for again when it had not looked on the web. Now the first answer is kept, and the page says in how many answers each engine looked.
- **Which sites the answers rest on.** `mktg aeo sources` lists them, each out of how many answers, and `mktg aeo answers --gaps` shows where a competitor is named and you are not.
- **Can AI open your site, page by page.** `mktg aeo look` names the closed pages, says what became of your own pages that AI cites, and says "not sure" where a request from here proves nothing.
- **A page to read.** `mktg aeo report` writes one page about AI answers: who is recommended, who instead, what is wrong, what to do first, and what was not checked. It stays on your computer. `mktg aeo report --dry-run` says where it would be. With `--out` it never writes over a file that is not an untouched report of its own, and neither does `mktg seo report`. In Studio's actions it is `seo.report` with `{"about":"ai"}`.
- **A fix to hand over.** `mktg aeo brief` writes the first fix that nobody has planned into a file of its own: what is the matter, what was seen, what should stand there, and when it is done. `mktg aeo brief 2` takes the second one, and the id of a fix works too. A file you changed is never written over.
- **An answer that nobody has read is no loss.** When it names you, the list of fixes waits until it is read. An answer that came from memory gives no advice about pages, because no page was read for it.
- **The numbers of older checks change.** A question now counts once for each engine, however often it was asked. So "4 of 60" can become "3 of 40" for the same check. Nothing was lost: the repeats are still shown with their question.
- **A change is now one of four things:** up, down, no clear change, or too few answers to say. Only answers to the same question, from the same engine, in the same country and asked the same way are put beside each other.
- **"No `llms.txt`" is no fault any more.** No engine says it uses the file to pick anybody, and Google says it does not. A page that asks not to be quoted is one now.

### `mktg seo report`

- It opens with the first change that is left, and no longer shows a fix you said no to or finished. Three steps at most.
- The bar of faults counts each page once, by its worst fault. Before, a page with three faults counted three times.
- Printed, or saved as a PDF, the folded tables are open. On a phone, each row of a table stands as a list, so nothing is cut off.
- Every number has its day, and a list at the end says what nobody looked at. It is called "SEO and AEO Report" only when there are AI answers in it.

### `mktg seo`

- **The local map search uses the width you chose.** It looked at a map that was one step too wide. A point that failed is "not read" and no longer counts as "you are missing there", and what is written down is what the scan really cost.
- **What nobody could read is not missing.** When robots.txt, a sitemap or llms.txt does not answer, `mktg seo health` says so and does not call it missing. A Google Analytics report says which days Google left out, and a number that is not there is unknown, not 0.
- **Opportunities** measure every page with the same business number and say which one. When a connected source fails, its name and the reason are shown.
- **Ideas** of one source are kept when the other one fails, and only the missing half is asked for again.
- **`mktg seo places`** also says whether Google's AI Overview cites you, whom it cites, and what people also ask. It comes from the same paid answer.

## [0.18.0] - 2026-12-31

This version was on GitHub only. On npm, 0.19.0 came after 0.17.1.

- **Your offer, checked.** `mktg brand truth check` compares your live pages and your waiting posts with `brand/product-truth.md`, and says where they disagree.
- **Words you ruled out.** `brand/claims.md` lists banned phrases and retired claims. `mktg lint copy` finds them in text, and `mktg lint media` finds them in pictures and films.
- **Rights.** `mktg rights` keeps what may be used where. Once a project has the register, publishing refuses a file that is not cleared for that place. Without one, it warns.
- **One ledger of posts.** `mktg schedule` lists what is planned, scheduled, published, failed or held, on every platform.
- **Limits before you post.** `mktg accounts limits`, `ready`, `health` and `note` say what a place takes, with the source, and "unknown" where nobody knows.
- **Old posts, used again.** `mktg inventory` ranks past posts and their clips. `mktg media repurpose` turns one film into files for Reels, TikTok, Shorts, LinkedIn and X.
- **Launch rules.** `mktg community check` reads a draft against the rules of a place on Reddit or Hacker News. It posts nothing.
- `mktg scorecard` counts only the posts that a verdict is based on. The pinned Blood Browser is 0.1.14.

## [0.17.1] - 2026-12-31

- `install.sh` is safe to pipe into `sh`. A download that stops halfway runs nothing.
- The social skills know the video, cover, caption and hashtag rules of Instagram Reels, TikTok, YouTube, LinkedIn and X, with sources. Posting times stand there as guesses to test.

## [0.17.0] - 2026-12-31

- **`mktg scorecard`** says which post formats work. Tag a post, write down what it brought, and read the result for each format. It gives no verdict before three counted posts.
- **Grok Bot can be the CMO.** `mktg update --host grok-bot` copies the skills there, and `grok-bot/cmo.template.json` is a template to import.
- **Linux:** the program starts on Debian 13 again. 0.16.2 needed libraries that only Ubuntu 24.04 has.
- A post that you send yourself is called `yours`, no longer `queued-local`. `mktg setup` points to `mktg start`.

## [0.16.2] - 2026-12-30

- The CMO skill says how to work in a browser that you can see in the terminal (`terminal-browser`), and hands over to you when a page asks for a sign-in.

## [0.16.1] - 2026-12-29

GitHub only.

- `mktg` starts without Node.js when it comes from npm, and `mktg route` answers faster.
- Built with Blood 0.0.26.

## [0.16.0] - 2026-12-29

- **Typefully and Postiz:** `mktg publish --adapter typefully --cancel` takes a planned post back, `--list-integrations` shows the connected accounts, and `--sync` fetches what became of the posts.
- **Studio** has a queue view in the calendar, comments on a post, and numbers you can save as CSV. A number that nobody measured is shown as a dash, not as 0.
- **X:** the sign-in asks for the right to upload media. Before, X refused a post with a picture.
- Studio answers MCP on this computer, at `/mcp`. What needs your yes is refused there.
- `cloud/` in the repository holds a relay that you can host yourself. Nothing uses it unless you set it up.

## [0.15.0] - 2026-12-29

- **One next step.** `start`, `grow`, `plan`, `status` and `cmo brief` now take it from the same place, so they no longer disagree.
- **43 skills instead of 53.** The old names lead to the skill that does the work now. `mktg cleanup` lists the copies of the ten that are gone.
- **No measured number is overwritten.** Every reading of a post or a site is kept.
- Repairs for safety, crashes and lost data in the command and in Studio.

## [0.14.0] - 2026-12-28

- **Studio runs in the browser too,** at `http://localhost:3001`, in step with the native window and the terminal. What needs your yes is refused there and leads you to one of the other two.
- A post that may already be out is not cancelled or sent again before somebody has looked.
- Built with Blood 0.0.25.

## [0.13.0] - 2026-12-28

GitHub only.

- **`mktg seo`** has new parts: `opportunities`, `cannibal`, `alerts`, `local` (your place on the map, point by point), `report` and `research-log`. `mktg seo health --render` reads pages that need JavaScript.
- **`mktg browser`** installs Blood Browser, a small program that reads public pages on your computer. Every download is checked against a pinned hash. Firecrawl helps out where a page blocks it.
- **AI answers** show the trend between checks, the sites the answers cite, and the searches behind them.

## [0.12.1] - 2026-12-27

GitHub only.

- A video no longer stays on the screen after you leave its page in Rex, and an upright video is sharp.

## [0.12.0] - 2026-12-27

GitHub only.

- **Videos play inside Studio's review,** in the window and in Rex, with a preview strip, the sound wave, and comments on a moment or a stretch of time.
- **The sound on another device:** open `/audio` of Studio there, and it plays in step with the picture.
- **Rex 1.1:** Studio opens as a block of its own.

## [0.11.2] - 2026-12-26

GitHub only. Repairs the packages: they held hard links.

## [0.11.1] - 2026-12-26

GitHub only.

- Videos play inside Studio, and a comment can name the second it is about.
- On a Mac, `mktg studio` opens the native window.
- `install.sh` installs marketing-cli without Node.js.
- `mktg doctor` no longer warns about tools and keys that are optional.

## [0.11.0] - 2026-12-23

You say one sentence to your agent, and it sets up the marketing with you until your first post is out. Nothing goes public without your yes. Studio is new, marketing-cli can post by itself from your computer, and the skills come to your agent app as a plugin.

This is the first version on npm since 0.10.0. It holds everything that GitHub called 0.10.1.

### Before you upgrade

1. **Close the dashboard of 0.10.** Press Ctrl+C in the terminal where it runs. An open one breaks as soon as the new program is there. When you have updated already, `mktg studio --close` closes it.
2. `npm i -g marketing-cli@latest` updates the program. **It no longer updates the skills in your agent app.** npm 11 warns that an install script is not covered by allowScripts. You can leave it so: the script only prints how to add the plugin.
3. `mktg update --plugins` adds the plugin to Claude Code, Codex, Antigravity and Cursor, through each app's own installer. Close the app and open it again.
4. `mktg cleanup` lists the copies of the skills that 0.10 left, and removes nothing. `mktg cleanup --confirm` removes them. Until then the app shows every skill twice. A file you changed stays, and so does every file marketing-cli did not write.

For the next version, close Studio with `mktg studio --close`, then do 2 and 3 again. Two exceptions:

- Cline and Windsurf have no plugin. For them, run `mktg update --host cline` or `mktg update --host windsurf` after each upgrade.
- In Antigravity, the old copies were in the folder its plugin now uses. If you changed one, step 3 moves that folder to `~/.gemini/marketing-cli-old`, so your version is not lost.

What becomes of your work:

- **Your goal, your plan and your brand files stay as they are,** and a project you used with 0.10 counts as set up. If a move was approved and nobody wrote down that it went out, you are asked whether it is out.
- **Posts in the old queue (`mktg-native`) were never sent by anything.** Studio and the CMO's brief name them once. Say yes, and your agent puts them into your posts, where you say yes or no to each (`mktg studio do queue.take-over`).
- The seven `mktg-*` agents are gone. What they did is now part of the skills. If you called one by name, ask `/cmo` for the same work, for example "review this page's copy".
- Exa and `EXA_API_KEY` are gone. Skills search the web with Firecrawl, which needs no key, and then with your app's own search.
- Studio has one port, `http://localhost:3001`. If you set `DASHBOARD_PORT`, set `STUDIO_PORT`. A page you saved, such as `/for-you` or `/publish`, leads to the page that has it now when you open it on 3001. The page for writing and scheduling by hand is gone: agents write, you decide.
- The address of a Postiz server of your own is set as `POSTIZ_API_BASE` in `.env.local`, no longer in Studio's settings.

### `--confirm` alone no longer publishes

**Nothing goes public, is sent to people or costs money without a yes from you that covers exactly that.** In 0.10.0, `mktg publish --confirm` sent at once. Now it shows everything that would leave and asks. In your terminal you type yes. An agent shows it to you and passes your yes on: `--yes-by "<your name>" --said "<your words>"`. A post you approve in Studio, or a move you approve with `mktg grow` on this computer, has your yes already.

**If a script or a CI job of yours publishes,** it now stops with `NEEDS_YES` (exit 2) and sends nothing. Set the yes once where it runs, for one place and with a limit:

```bash
export MKTG_STANDING_YES="Ana: typefully, 3 a day"
mktg publish --adapter typefully --confirm --json
```

It never holds for what costs money, such as a post on X. Files, dry runs and the local queue need no yes.

- A yes is good for one go. If a word, a picture, an account, the time or a price changed since you were asked, you are asked again and told what changed.
- One item that cannot go now stops all of them, before anything is sent. In 0.10.0 the others went out.
- `mktg publish --cancel`, `mktg release --confirm` and `mktg outbox retry`, `mark-sent`, `take-down` and `timer on` ask too. So does `mktg tool`, before a tool changes, sends or spends something.
- **What you decide in Studio, your agent can pass on too,** once it showed you what that means and you said yes. Activity shows your words, with **Take it back** where that is possible. `mktg studio do --list` has the command for each.
- **You alone connect an account, type a key, raise a monthly limit and let posts go out by themselves.** Your agent can always lower a limit or make a place ask again.
- `marketing/yes.json` in your project says when, who, in which words, for what, and what came of it. [SECURITY.md](SECURITY.md#your-yes) says what this protects you from, and what not.

### If a script of yours calls mktg

No command and no flag was removed. These answer differently:

- `mktg update` no longer copies files. Without a flag it reports what each agent app has and which command to run. In its JSON, each app in `hosts` has `state`, `pluginVersion`, `detail` and `commands`. `agents`, `totalAgents` and `versionChanges` are gone.
- `mktg init --json` has no `agents`. `skills` now holds `copied`, `hosts` and `plugins` instead of `installed`, `skipped` and `failed`. `mktg list --json` has no `agents` or `agentTotal`, and `mktg status --json` has no `agents`.
- `mktg init` asks nothing any more. It makes the files and names the command that adds the plugin. `--plugins` runs it.
- `mktg publish --input` sends the manifest you give it. Before, a `publish.json` in the folder was used instead, without a word.
- An item for Postiz with `metadata.publish_at` is scheduled now. That field was ignored, and the item stayed a draft.
- `mktg studio`, run by an agent, opens Studio. It only showed what it would do; `--dry-run` still does. `mktg studio --dry-run --json` gives the same address for `urls.dashboard` and `urls.api`, and has no `env.DASHBOARD_PORT`.
- Studio's API takes a change only with `Authorization: Bearer <token>` and `Content-Type: application/json`, as documented in `skills/cmo/rules/studio-api-index.md`. In `mktg studio do screen.open`, `skill` is gone, and `library` leads to Made for you.
- **An option or a word that would be ignored is refused, with exit code 2.** Take it out of your script, it never had an effect.
- `mktg skill validate` ends with exit code 4 for a skill that is not valid, `mktg compete scan` when no page could be read, and `mktg media` with exit code 3 without FFmpeg.
- `mktg cmo brief` is a command now. If you used the one word `brief` as a prompt, write `mktg cmo "/cmo brief"`. `brief` in the answer of `mktg cmo take --json` has a new form: `today`, `asked` and `areas`.
- In a terminal, `mktg plan`, `doctor`, `compete`, `publish` and `studio` print their text only. A pipe, `--json` and `--fields` get the data as before.

### Security

If you use Studio, update. Two things could go wrong before:

- **While Studio was open, a page from another server on your own computer could write files into your project's `brand/` folder.** Studio now takes a change only from its own window, or from a program that sends the token. Pages on the internet could never do this.
- **Somebody else's project could be made to do harm when you opened it in Studio.** Its `.env.local` could decide which copy of `mktg` Studio runs, and Studio gives that program your keys. It could also name the address a key you type into Settings is sent to. Neither works any more. If such an address is yours, type it into Settings too, or set it in your shell.

Studio also opens and saves nothing in a hidden file or folder or in `node_modules`, a key is never repeated on the screen or kept with an answer, and the cookie of Studio's page is no longer the token that agents use.

### Set up in one talk

- **Say "set up the marketing for my-site.com" to your agent.** A project folder or one sentence works too. It shows you who it thinks buys from you and how you sound, then a first post, ready for your yes. It asks two or three questions, one at a time. "Set up" now means that something is really out.
- Your agent reads up to nine pages of your site, with the colours, the logo, the prices and the opening hours. Every line it writes says where it came from or that it is a guess. A number, a quote or a customer that is not on your site is refused.
- **No account anywhere is fine.** Say that you post by hand, and the first post and the week after it are made for WhatsApp, Facebook or a note on a door. The week has as many posts as you want, from 1 to 14, or none.
- The first pictures come square, wide and tall, in your colours and type, with your logo as it is, drawn by a browser or a Mac you have already. After a change, a picture can be drawn again.
- The skill is called `marketing-setup` now. The old name `mktg-setup` still works.

### Studio is new

- **Studio opens by itself the first time your agent has read something,** and downloads nothing. The first start used to fetch about 500 MB. `mktg studio --close` closes it, and `MKTG_STUDIO_OPEN=false` keeps it from opening by itself.
- **Every post looks like it will on its platform,** with your name, your logo and the picture. You approve it, change the words right in it, pick another time or say what you want. A yes covers the exact words, pictures, date and account you saw. Phrases people know from AI are underlined, and one press asks for plainer words.
- **You can change your mind after your yes.** An approved post can have another time: drag it in the Calendar or press its date. Your yes still counts, because the words, the pictures and the account are the same. When an agent moves it, it needs your yes again. "Leave it out" can be taken back with Undo.
- **Each post says in whose name it goes out,** and what stands in its way. When a sign-in has ended, the post that waits for it stands first on Home, with one button that signs in again.
- **Made for you holds every page, picture and video that your CMO made.** Press a part of a page, or mark words in it, and say what should change. When your agent has saved, what changed stands beside it, old words against new. A finished page says how it gets onto your website.
- `mktg show <file> --as <name>` looks at a page at the width of a phone and of a computer before you see it, and gives the agent the list of what is cut off, covered or missing.
- Plan, Calendar, Results, Search, AI answers, Leads, Brand, Accounts, Rules, Settings and Activity each have a page. Rules is short: one switch for each place, what asks you all the same, and what a month may cost.
- **`mktg tui` opens the same Studio in the terminal,** with the same posts, keys and rules, live. `/` finds anything, `@` opens the talk, `.` points at something. `mktg tui mcp` lets an agent see and move that window. It never speaks or decides for you.

### Talk to your CMO

- **What you write in Studio reaches your agent, and its answer comes back there.** Every message says where it is: sent, seen, working or done. When nobody is there it waits.
- **Point at what you mean:** press `P` on any page, choose a post, a search, a company or a day, and say what you want. Pictures can go along. A word in the talk sends, spends and publishes nothing.
- **Any agent can be the CMO,** one at a time: Claude Code, Codex, Cursor, Gemini or another. The work stays when the agent changes. To begin, paste this into it: "Be my CMO. Run mktg cmo take --as <the name of your app, such as claude>, then mktg cmo listen --as <the same name>, and answer what I write."
- **`mktg cmo brief` says what matters today:** at most three things across your whole marketing, each a question you can answer with yes or no. After that it says where every part stands.
- **Everything you can do in Studio, an agent can do with a command.** `mktg studio do --list` shows each one and who may do it, and `mktg studio read <page>` says what a page shows you.
- **`mktg route` answers any question in plain words.** Ask "nobody opens our newsletter" and it names the skill, the command and what your own files already say about it. When it is not sure, it says so.

### A plan, and a page that says how it is going

- **`mktg grow` holds a plan of several moves,** and you answer each with yes, a change or no. Every command and file from before works as it did.
- **`mktg notebook` is the page your CMO keeps about your marketing.** It names at most one gap at a time, with what was seen and what it takes from you. You answer with yes, later or not for us, and a yes starts the work. `mktg notebook look` reads for free what a stranger sees of you.
- **`mktg teardown` takes brands like yours apart:** what each promises, the ads it runs, what search and AI answers bring it, its posts and its emails. It names the price and asks before it pays for anything, and it asks about your own country.

### Post without a scheduling service

- **marketing-cli can post by itself, from your computer, with your own accounts.** `mktg accounts connect <place>` gets one place ready when a post first needs it. For Bluesky and Mastodon that is one press. Postiz and Typefully still work, for when you want them.
- **X, Threads, LinkedIn, Instagram and eight more need no connection.** The page opens with the post in it or the words copied, and you press Post. Studio reminds you when its time has come, and takes the link once it is out.
- `mktg outbox` shows what waits, what went out and what needs you. A post never goes out twice: when an answer is unclear, mktg says so and waits for you to look.
- **Posts go out while Studio is open.** `mktg outbox timer on` asks for your yes, and then makes a Mac check the outbox every minute. If the Mac was asleep, a post up to three hours late still goes. After that it asks you.
- `mktg publish --adapter postiz` fills in what an ordinary post needs on X, Instagram, YouTube and TikTok, never guesses a channel, and `--cancel <post-id>` takes back a post it scheduled.

### Be found, and find customers

- **`mktg aeo` finds out whether AI recommends you.** It asks ChatGPT, Gemini, Perplexity, Copilot and Google's AI answers the questions your buyers ask, shows who gets picked instead of you and what AI gets wrong, and names the fix worth the most first. The price is said before anything is asked. It reads the `.aeo/` folder that the skill of 0.10.0 wrote.
- A business without a website can use Search and AI answers too, and both look in your own country.
- **`mktg leads` finds companies that fit, checks them, and has a message ready for the few to write to today.** Each answer has its source, and a guess is marked. Nothing is ever sent by itself. Whoever says no, or asks to be forgotten, never comes back. The CSV files that `lead-generation` wrote still work: `mktg leads bring <file>`.

### Voice, clips and pictures

- **`mktg voice` turns text into speech with your own ElevenLabs account,** and `mktg transcribe --with elevenlabs` is a second way to turn speech into text. whisper.cpp stays the default, because it is free and nothing leaves your computer.
- **"Cut my talk into clips" works.** You choose passages by their words, and `video-content` cuts them from the original, with captions.
- **`mktg transcribe` gives the right times again.** Everything after a long pause came too early. [docs/transcribe.md](docs/transcribe.md) says what can still go wrong.
- `image-gen` changes one thing on a picture and counts whether any other pixel moved. Slides come with a check that nothing is cut off. Higgsfield jobs say what they cost and wait for your yes.

### Fixed

- **A broken file was taken for an empty one, and then written over.** This cost you what stood in it, such as the competitors you watch, the tasks you had ticked off or your own catalogs. Now the command names the file, says what is wrong and leaves it alone.
- **`mktg brand reset` keeps the record of what was sent.** It used to delete it, and the same post could then go out a second time. A reset that is stopped halfway loses nothing.
- **The same post through Typefully, or email through Resend, does not go out twice** when you run the command again after an unclear answer.
- **`mktg catalog add` and `mktg catalog sync` wrote into the installed package, and the next update deleted it.** They now write `catalogs-manifest.json` in your project. Put it in Git with the rest.
- `mktg update` keeps a skill you changed. 0.10.0 wrote its own version over it.
- **Saving a key in Studio leaves the rest of `.env.local` as it is,** and a saved file keeps its file mode and its letters.
- When several agents save at the same moment, all of it is kept. A program that is stopped while it saves leaves the old file, never half of a new one.
- When Studio cannot start, it says why and ends with an error code. A large video no longer fills the memory.
- **The words and names you ruled out hold for a calendar, an ad and an email too,** and are found in Chinese, Japanese, Korean and Thai.
- `mktg seo sync-keywords` keeps what you wrote below its table. `mktg compete` and `mktg init --from` read pages in older alphabets with their own letters, and `mktg compete` notices a price that changed in the text of a page.
- A skill of your own project works in `mktg route`, `mktg run` and `mktg skill info`.
- `mktg ad`, `mktg brand evidence`, `mktg brand refs` and `mktg brand research` accept their own flags, and `mktg media sample --cuts` works with FFmpeg 9.
- `mktg cmo` ends with an error when the agent program fails halfway, and `--timeout` stops all it started.
- Numbers nobody could name a source for are gone from the skills for ads, tracking and launches.
- Studio opens on a computer without git.

For people who work on marketing-cli: contributor workflows and Blood workspace rules live in `CONTRIBUTING.md`, `AGENTS.md`, and `blood/AGENTS.md`.

## [0.10.1]

Never on npm. GitHub used this number for a short time in December 2026, so a plugin installed from there may show it. Its changes are part of 0.11.0, above.

## [0.10.0] - 2026-12-21

### If a script of yours calls mktg

- `mktg init --json` returns `project.goal: null` until someone gives a goal. It used to say `"launch"`.
- `mktg lint copy` now fails on a customer count or a result with no source, so a check that passed before can fail.
- `mktg publish --confirm` refuses an item whose content is only a file path.
- `mktg run <skill> --complete` leaves the skill text out of its answer. Add `--with-skill` to get it.
- `mktg plan` no longer returns "run for the first time" tasks, and lists fewer once there is a goal.

### The growth loop

- **`mktg grow` runs marketing from a goal to a measured result.** Bare, it says where things stand and the one next step. Each step (`goal`, `numbers`, `focus`, `move`, `message`, `agree`, `made`, `approve`, `live`, `progress`, `measure`, `avoid`, `drop`) saves an answer and returns the step after it. Before this, nothing stored a goal, a live link or a result.
- It keeps the owner's yes: the message is saved with the move, so everyone sees the same words, and it is agreed before anything is made, the exact files are approved before anything goes out, and work that changed after the yes goes back to the owner.
- Finished work is held to the agreed proof. A customer count that is not in it is refused, in words or digits, in Markdown, HTML or SVG. Lines a rule cannot judge (superlatives, promises, quotes, numbers) are listed for the owner beside the proof and their limits.
- The words and names the owner ruled out are refused in the message, in finished work and in `mktg lint copy`. `mktg grow avoid` adds one at any time.
- Changing a goal that is still running takes the owner's yes and leaves a line on their page. A limit left out of the new goal stays.
- `live` asks what was seen there, refuses a queue or a draft, and can be saved again to correct it.
- Work is not finished until someone who did not write it has read it, and what they found is saved. An agent cannot give the owner's yes.
- A result is judged by its share as well as its count: 41 sign-ups from 9,000 visits is no success when it was 21 from 1,900. "Clear" means the change is bigger than luck would make.
- When the goal is far off its pace, the sums say where that pace leads.
- News that comes early goes in with `mktg grow progress`. A move is judged on its date, or as soon as it reaches its number.
- It works out the sums and marks counts that are too small to judge. An unknown number stays unknown.
- It fits the owner: a move over their hours, or over what is left of this month's budget, is refused, a result due after the goal's date is refused, and once this week's hours are used the next step is to wait.
- A misspelled field, a wrong type or a sample left unfilled is refused by name. A step out of turn names the command that comes next.
- `marketing/GROWTH.md` is the page people read, brought up to date on every look. `marketing/growth.json` is the record.
- `mktg plan`, `mktg status`, the home screen and the session hook lead with the same step.
- `mktg route` understands how founders ask: "what should I do next", "where were we", "how do I get my first 100 customers".
- `/cmo` is rewritten around the loop, with `rules/grow.md` for the judgment in each step. `mktg-setup` asks one message and saves a goal.
- A skill loaded for a move with `mktg run <skill> --with-context` gets a `brief`: the agreed message, its proof, the owner's limits, and what earlier moves taught. The brief outranks the skill's own folder, tone and score.
- `--input -` reads JSON from stdin, for text with apostrophes.

### Changed

- Once there is a goal, `mktg plan` and `mktg status` stop listing blank brand files and content to send. The current move decides both.
- `mktg init` no longer assumes the goal is "launch". `project.goal` is `null` until someone gives one, and its first next step is the growth loop.
- `direct-response-copy` covers a printed sheet and what to say in person. Its unsourced uplift percentages are gone.
- `mktg plan` no longer lists every skill as something to run "for the first time". It lists runs that ended partial or failed as `finish-<skill>`.
- `mktg plan complete` refuses a brand file that is still the blank template.
- Refreshing an old brand file names the skill that owns it instead of `/cmo`.
- The setup skill no longer asks about posture or Studio. Studio stays off until someone asks for it.
- `mktg run <skill> --complete` leaves the skill text out of its answer. `--with-skill` puts it back.
- Brand files have one table of review days, used by `SCHEMA.md`, every command and Studio.
- `lead-generation` has a list you build by hand for when Exa Agent is not set up. It used to stop there.

### Campaign, media and installation checks

- Added `mktg lint campaign` to compare actual and expected row counts, account targets, scheduled days, individual thread lengths, duplicate copy, reused time slots and local files.
- Updated the Typefully skill to preview edits and verify saved posts. It can keep media per thread part, append channel-specific copy, reject stale drafts and profile mismatches, clear scheduled dates or plan without publishing. Scheduled edits require explicit confirmation.
- Fixed Node module loading for the bundled Typefully script and removed the API-key preview. The adapter validates local media, uploads only raw bytes and checks prior deliveries before uploading again.
- Added effects-only replacement and mute options, an audible-track check and real two-pass encoding. Enforced HDR conversion before SDR tagging. Encodes preserve prior output files.
- Improved brand kit parsing for labeled bullets, tables, standalone composition guidance and working web colors. Doctor reports when the local Codex plugin cache lags the CLI.

### Fixed

- **Studio could not start when marketing-cli was installed from npm.** The packages it runs on were never installed. The first `mktg studio` of each version now downloads them (about 500 MB), and says why if it cannot. GitHub now installs the real package and starts Studio on every pull request.
- **Antigravity never loaded the synced plugin:** `mktg init` and `mktg update` filled `~/.gemini/config/plugins/marketing-cli/` without a `plugin.json`, so Antigravity ignored the folder. They now write it.
- **Antigravity skipped the 4 research agents** because it rejects `model: opus`. All 7 agents now use `model: inherit`, the model of the session that starts them.
- **No second copy of every skill in Antigravity:** when Codex is a target too, both share `~/.agents/skills`, which Antigravity also reads.
- `backlink-prospector` uses whichever Exa search tool the host has.
- **`mktg lint copy` let invented claims through.** "Trusted by 5,000 cafes, saving 30%" passed with the same warning as a price. A customer count or result with no source on its line is now an error, a plain price is not, and empty words such as "delve" get a warning. It reads HTML and SVG by what the reader sees.
- **`mktg publish` shows what each item would send**, and refuses to send one whose content is only a file path.
- `mktg init --from <url>` says in its JSON whether the page was read, why not, and what to read instead.
- An input that is not valid JSON says what is wrong with it.
- `mktg ship-check --dry-run` said "pass" for checks it had not run. It now says "not run".
- Learnings are dated by the local calendar. An evening entry in Toronto used to get tomorrow's date.
- Skills no longer hand over to skills that do not exist, and a test fails when one does. Skills that write a brand file treat a blank template as a first run.

## [0.9.0] - 2026-12-20

### Added

- **4 new skills (47 -> 51 total: 50 marketing skills + 1 `/cmo` orchestrator):** `attribution`, `ab-testing`, `ads`, and clean-room `remotion-video` (plus Remotion detection in the tool registry). Offers guidance folded into `pricing-strategy`.
- **12 zero-dependency standalone MIT Node CLIs under `tools/clis/`** (`beehiiv`, `dataforseo`, `dub`, `ga4`, `google-ads`, `google-search-console`, `kit`, `meta-ads`, `paddle`, `plausible`, `resend`, `tolt`), indexed by `tools/clis/manifest.json` and accessible via `mktg tool`.
- **5 clean-room end-to-end CMO flows:** `brand-kit`, `brief`, `ad`, `email-template`, and `video-ops`.
- **4 new CLI commands (27 -> 29 total after removing 2 legacy commands):** `mktg ad`, `mktg lint`, `mktg index`, and `mktg tool`.
- **Universal 14-host root-native manifests and adapters** (`plugin.json`, `gemini-extension.json`, `.antigravity-plugin/`, `.claude-plugin/`, `.codex-plugin/`, `.agents/`, `.cursor-plugin/`, `.omp-plugin/`, `.opencode/`, `.pi/`, `.kimi-plugin/`, `.grok-plugin/`, `.devin-plugin/`) plus `mktg update --host all`.
- **Bundle integrity verifier:** `scripts/verify-bundle.mjs`, wired into `.github/workflows/pr-checks.yml`.

### Changed

- Purged round-2 bloat, obsolete docs, and duplicate binaries; tarball shrunk from 2.19 MB to 1.50 MB (-31.5%).
- Removed `src/commands/skill-check-upstream.ts` and `src/commands/skill-upgrade.ts`.

### Fixed

- Fixed Typefully media dedupe, TTY output determinism, and `playwright-core` bundle externals.
- CI (`pr-checks.yml`): build the CLI before running tests so bundle-integrity tests verify `dist/cli.js`, and skip the lavfi ffmpeg test when `ffmpeg` is absent (`8458b8c`).

## [0.8.0] - 2026-12-19

### Added

- **4 clean-room skills:** `conversion-tracking`, `marketing-brief`, `marketing-loops`, and `reverse-engineer-marketing`.
- **2 new CLI commands:** `mktg email` and `mktg media` (27 commands total in `v0.8.0`).
- **7th agent:** `strategy-reviewer` (7 agents total: 4 research, 3 review).
- **CI hygiene gates:** `scripts/check-versions.mjs`, `scripts/check-em-dash.mjs`, `scripts/check-json-duplicates.mjs`, `scripts/check-hidden-content.mjs`, and `scripts/hidden-content-allowlist.json`.
- Studio editorial command center redesign, secure WebMCP tool surface, OpenSEO 0.1.6 integration, and evidence-led strategy review (landed on `main` after `v0.7.0`).

### Removed

- **Skill prune (76 -> 47 skills, 15.9k description chars total):** removed 33 redundant or external-delegated skills (`axi`, `brainstorm`, `deepen-plan`, `marketing-demo`, `paper-marketing`, `slideshow-script`, `tiktok-slideshow`, `app-store-screenshots`, `resend-inbound`, `agent-email-inbox`, `visual-style`, `voice-extraction`, `firecrawl`, `mktg-x`, `summarize`, `remotion-best-practices`, `cmo-remotion`, `higgsfield-soul-id`, `higgsfield-product-photoshoot`, `exa-search`, `exa-contents`, `build-with-exa`, `company-research`, `openseo-project-setup`, `openseo-coach`, `openseo-keyword-research`, `openseo-keyword-clustering`, `openseo-competitive-landscape`, `openseo-competitor-analysis`, `openseo-link-prospecting`, `manim-composer`, `manimce-best-practices`, `manimgl-best-practices`).
- Removed `src/commands/dashboard.ts` and stale `.amp/services.yaml` loopback test (`7e11e36`).

### Fixed

- **`mktg studio` could not start from an npm install.** The package shipped `studio/server.ts` without the `studio/server/` directory it imports. `studio/server` is now in `files`, and the tarball test requires it.
- **Commands that spawn a process failed under Node.** The Bun compatibility shim had no `Bun.spawn`, so `mktg cmo`, `mktg transcribe`, `mktg verify` and `mktg update --upgrade` could not run from the published binary. The shim's `Glob.scan` also ignored the `{ cwd }` form, so `status`, `plan`, `dashboard` and `seo` counted zero files under Node.
- **Typefully publishing used a retired API.** The adapter and the `doctor` key probe now use Typefully API v2 (`/v2/social-sets/{id}/drafts`, bearer auth). v1 was retired on 15 June 2026. Set `TYPEFULLY_SOCIAL_SET_ID` when the account has more than one social set.
- **Image skills named retired Gemini models.** `gemini-3.1-flash-image-preview` and `gemini-3-pro-image-preview` were shut down on 25 June 2026. Skills now use `gemini-nano-banana-2.1` and `gemini-3-pro-image`.
- **`mktg release` reported success when a stage failed.** A failed tag or npm publish now exits 4 with `failed_stage` and `recovery` steps. The `--confirm` check runs before the test suite instead of after it, and `--confirm` on a machine that is not logged in to npm stops with `NPM_AUTH_MISSING` (exit 3) before anything is bumped, committed or tagged.
- **Neither release route could finish.** `mktg release --confirm` ended in a failed `gh release create` every time, because GitHub refuses a release for a tag that exists only locally; the tag-triggered workflow failed at its publish step on every run, because the repository holds no npm token. The command no longer creates the GitHub release, and the workflow no longer needs a token (see Changed).
- **The test suite wrote into the developer's real home directory.** Running `bun test` reinstalled every skill and agent under `~/.claude` and wrote summaries to `~/.mktg`. The CLI now resolves the home directory through `HOME`, and a test preload points the suite at a temp directory.
- **`mktg transcribe --confirm` did nothing, and a run overwrote earlier output silently.** A run now refuses (exit 2) to overwrite an existing `<name>.wav`, `<name>.wav.srt` or `<name>.txt` unless `--confirm` is passed, and `--dry-run` lists them in `would_overwrite`. Output paths that are symlinks, or that are the source file itself, are refused in every mode. The source is compared by file identity, so `Tone.WAV` on a case-insensitive disk is no longer planned as its own output.
- **`mktg brand diff` could never report a change**, because nothing wrote the baseline it reads. It now records the hashes it compared in `.mktg/brand-hashes.json` (not with `--dry-run`), so the next diff reports what was added, modified or deleted since. The baseline is per project. A malformed baseline is reported in `baselineWarning` and replaced.
- **`mktg skill add --mode` was advertised and never read**, and `skill add --mode recreate foo` took `recreate` as the skill. The flag is removed (`UNKNOWN_FLAG`, exit 2); a dash-prefixed argument is never taken as the source except after `--`.
- **Studio reported the wrong version and the wrong brand folder.** `/api/health`, `mktg-studio --version` and `mktg studio --dry-run` report the installed marketing-cli version instead of `0.1.0`. Settings > Brand health and the `/` redirect read the project's `brand/`, not the copy shipped inside Studio.
- **The agent-facing Studio API docs did not mention the bearer token**, so an agent following them got 401. The docs, the `/cmo` Studio rules and `GET /api/help` now give the public routes, the token location and the header.
- Stopping the Studio launcher during startup no longer leaves the API server running.
- **`mktg publish` was not safe to dry-run, and did not say what happened.** Found by running it over 817 flag combinations against a local recorder:
  - A dry run and the read-only listings (`--native-list-posts`, `--list-integrations`) wrote files: a native account with a generated key, `providers.json`, a Postiz sent-marker. They now write nothing; a corrupt marker or unreadable account is reported, never renamed or replaced.
  - A run in which items failed exited 0. It now exits 4 with the full result as data, in dry runs too.
  - `published` counted drafts and local queue entries. It now counts only items actually sent or scheduled; `drafts`, `queuedLocal` and `writtenFiles` report staged work.
  - A Typefully item with `publish_at` was sent or scheduled but reported as `draft-external`. The status now comes from Typefully's answer; an answer that does not confirm the request is `failed`.
  - A Postiz run killed part-way re-created accepted items when resumed, and a 2xx answer that could not be parsed was re-sent to `<base>/api`. Each item is now recorded as pending before its request and as sent when accepted; a resumed run skips sent items and reports a pending one as unconfirmed instead of sending it again. A run holds a lock, so two runs on one campaign cannot both send.
  - An unknown `--adapter` exited 0 with an empty result, and `--adapter` with no value was dropped, so a confirmed run went through every adapter. Both are now refused (exit 2).
  - A confirmed run that failed left a native account or an empty marker behind. It now leaves nothing.
- **Failed work counted as done.** `mktg run <skill> --complete --result failed` (or `partial`) was treated as completed, so `mktg plan` dropped the skill's task. Only `--result success` advances the plan now; the failed run stays recorded.
- **The CLI misread 37 of its own skill descriptions.** The frontmatter parser did not understand YAML block text (`description: |`), so descriptions came back starting with `| `. It now reads block scalars, quoted and multi-line values, flow sequences, CRLF and a byte-order mark, and a test compares it with a YAML parser on every shipped skill.
- **`/cmo`'s first two review gates named skills the package does not ship.** Gates 1 and 2 now run from the shipped rule file; `editorial-first-pass` and `ai-check` are an optional extra. Gate 3 passes on the content reviewer's `VERDICT: SHIP`, gate 4 on an SEO analyst score of 8/10 or more.
- `/cmo` documented `--result success|failure`; the CLI accepts `success | partial | failed`.
- `higgsfield-generate`'s description exceeded the 1,024-character limit.

### Security

- **A project's `.env.local` could turn off Studio's authentication.** Studio applied every key from the project file, so `MKTG_STUDIO_AUTH=disabled` in a cloned repository made private routes answer without a token. The API server, the launcher and the `mktg` child process now apply the CLI's rule, and Bun is started with `--no-env-file` and an empty `--config` in the project directory, so neither the project's `.env.local` nor its `bunfig.toml` preload is loaded unfiltered.
- **More keys are refused from `.env.local`.** Studio's own control keys (`MKTG_STUDIO_TOKEN*`, `MKTG_PROJECT_ROOT`, `MKTG_BRAND_DIR`, `MKTG_STUDIO_DB`, `STUDIO_API_BASE`, `DASHBOARD_HOST`, `BROWSER`), proxy and TLS settings (`HTTP(S)_PROXY`, `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_*`) and shell start-up files (`BASH_ENV`, `ENV`, `ZDOTDIR`). Keys are compared case-insensitively. A provider base URL is refused whenever the shell holds that provider's key, even if the file defines a key too; `POST /api/settings/env` applies the same rule.
- **Studio file routes followed symlinks out of the project.** `/api/cmo/content/file` (read and write), `/api/assets/file` and `/api/cmo/content/media` now refuse a path whose real location is outside the project root, through a symlinked file, parent directory or write target. Reads use a descriptor that is verified after opening. `/api/brand/files` lists a symlinked brand file as missing.
- **`bun run dev`, `dev:all` and `start` in `studio/` listened on every interface.** They now bind `127.0.0.1`, like `mktg studio`.
- The launcher refuses to start, with the fix, when it was started directly with Bun from a project whose `.env.local` holds a refused key.
- Known and still open: `GET /api/auth/bootstrap` gives the session token to any local process; a write can still race a swapped parent directory; a hard link to a file outside the project is readable. All three need a local process, not just a cloned repository.

### Changed

- **`mktg publish` contract.** Exit 4 when any item failed. `published` means sent or scheduled; new counts `drafts`, `queuedLocal`, `writtenFiles`. Typefully items can now be `sent`. Listings and `--native-account --dry-run` return `accountState` (`present | missing | unreadable`). Postiz marker entries may carry `state: "pending"`. A corrupt Postiz marker now stops the run instead of being archived and everything re-sent. Studio treats an exit-4 result as data.
- **marketingskills' current skill names resolve.** `pricing`, `referrals`, `launch`, `free-tools`, `cro`, `schema`, `popups`, `signup`, `onboarding`, `paywalls`, `emails`, `social`, `analytics`, `ad-creative`, `lead-magnets` and `link-building` redirect to their marketing-cli counterparts.
- **`THIRD_PARTY_NOTICES.md` credits every origin the skills record** (AXI, Exa, Higgsfield, OpenSEO, Typefully, ElevenLabs, Manim, Remotion, and the `/cmo` references taken from Marketing Skills). It records that `remotion-dev/skills` declares no licence.
- **Releases publish through npm trusted publishing, staged for approval.** `.github/workflows/release.yml` runs when a `v*` tag is pushed, proves its identity to npm with OIDC (no stored token), and stages the version with `npm stage publish`; it becomes installable after a maintainer approves it on npmjs.com with 2FA. The workflow skips the publish when the version is already on npm, checks that the tag matches `package.json`, and creates the GitHub release. One-time setup: add a trusted publisher for `release.yml` in the package's npm settings.
- **`mktg release` uses a hand-written `## Unreleased` section as the release notes.** The section takes the version as its heading; the generated commit list is added only when there is no such section or it is empty. Before, the generated list was inserted above `## Unreleased`, which left the curated notes stranded under the wrong heading.
- **`mktg release --confirm` refuses to publish when npm has `ignore-scripts=true`** (`NPM_SCRIPTS_DISABLED`, exit 3). With scripts disabled a publish skips the build and the package clean-up; 0.7.0 was published that way and shipped a `workspaces` field.
- **`mktg release` output changed.** `gh_release_created` and the `gh_release` value of `failed_stage` are gone. A new `next_steps` array says what is left after a successful run: the `git push` command, and what the Release workflow does when the tag arrives. The command still never pushes.
- **Optional third-party CLIs are no longer installed automatically.** A global install used to run `npm i -g @higgsfield/cli` silently. It now prints the install hint; set `MKTG_INSTALL_OPTIONAL_DEPS=1` to opt in. `mktg doctor` still reports what is missing.
- `CONTEXT.md`, `AGENTS.md` and a new `THIRD_PARTY_NOTICES.md` ship in the npm package. The notices file carries the MIT notice for the skills adapted from Corey Haines' Marketing Skills.


## v0.7.0

### feat

- opt-in TOON output via global `--format <json|toon>` (AXI principle 1): JSON stays the default contract, errors always stay JSON (npm 0.7.0 was published from a commit after the `v0.7.0` tag, and that commit includes this)
- agent-contract hardening + AXI alignment + repo-wide drift cleanup
- OpenSEO backend-awareness + onboarding handoff (OpenSEO S5: native feel)
- Pulse SEO readiness card + /api/seo/status bridge + self-host docs (OpenSEO S4)
- mktg seo command group: binding, named readiness, keyword sync contract (OpenSEO S3)
- adapt 7 OpenSEO workflow skills + Backend Selection rewiring (OpenSEO S2)
- portable mktg route + dashboard JSON-only + studio resolve doctor check (M4)
- research_adapters capability + mcp block + openseo catalog (OpenSEO S1) + sync/status honesty (P9-B)
- per-item status truth enum + Studio label parity
- one-shot activation envelope + rich prerequisites with --strict
- honest run lifecycle: event loaded|completed, --complete/--writes/--result
- add /axi as main AXI catalog router
- first-class Exa agent-skills (search, contents, company, leads)
- add seo-machine + off-page-seo (Exa-native SEO infrastructure) (#35)
- chrome cleanup, IA consolidation, Pulse rebuild, primitives unification, perf hardening
- shared manifest sync, skill count single-source, tarball strip
- localhost-only studio API with token auth

### fix

- bundled skill install by default; ai-agent-skills delegation opt-in via MKTG_USE_AI_AGENT_SKILLS=1
- freshness test uses 91d window; strip em-dashes from UI source (lint guard)
- re-export normalizeSignalRow after signals route extract
- thermo-review follow-ups: studio status type parity, catalog base_default, playbook drift lock, run.ts extraction
- drop em-dash from dx comment (lint guard)
- accept ?fields= masks on empty lists (fresh-DB parity)
- replace em-dash in queue comment for CI lint guard
- validate --writes before dependency lookups
- raise tarball beforeAll timeout for larger skill tree
- sync skill/agent count copy + calendar Today button typecheck
- green CI for Exa port + wire foundation skills
- e2e auth, queue, brand freshness + quality restructure (#36)
- bump marketplace.json plugin versions to 0.6.0
- sync plugin manifest versions to 0.5.7
- cmo orchestration cleanup, frontmatter normalization, archetype schema
- kill silent error swallow, fix success screen lie, clean up demo seed

### refactor

- split postiz adapter into focused modules
- single --fields choke point + peel content/publish studio routes
- extract shared project/brand assessment into project-assess
- finish thermo quick-wins: args/monorepo, OpenSEO contract, SSRF, dead UI
- extract wrapRoute handlers from server.ts
- split publish.ts into focused core/publish modules
- split skill-lifecycle.ts into focused modules
- simplify pass: canonical args helpers, cast-free guard, shared template state, writer index

### docs

- pass-2 audit from 30 Grok reviewers + fix fields test
- link OpenSEO tracker Phase 12 to PR #52
- link OpenSEO tracker rows to PR #51
- link OpenSEO tracker rows to PR #50
- link OpenSEO tracker P5/P6 to PR #49
- link plan tracker P6/P7/P8 to PR #47
- link OpenSEO tracker rows to PR #46
- link OpenSEO integration plan from docs index
- plan OpenSEO as first-class SEO plane in mktg
- link plan tracker P5 to PR #45
- link plan tracker P2/P4 to PR #44
- link plan tracker P1/P3 to PR #43
- link CLI improvement plan from docs index
- add full CLI improvement plan from dogfood findings
- utilize offline skills into a real GTM pack
- exercise all 64 marketing skills with per-skill artifacts
- add launch copy artifacts from skill dogfood run
- note Studio test script and cloud UI proxy gotchas
- bump stale '51 skills' anti-pattern callout to 56

### chore

- drop unused CONTENT_REINDEX_BODY void in content routes
- market mktg with real brand memory + launch artifacts
- v0.6.0: seo-machine + off-page-seo + Exa-native rebuild
- release v0.5.7

### test

- diagnostic output for activity fields probe in CI
- unique port for agent-dx suite (3993): 3997 collides with mktg-bridge-routes
- add lane 7 lighthouse + bundle assertions report
- real end-to-end coverage across 9 lanes

### ci

- run studio tests + typecheck in pr-checks; fix time-of-day funnel flake

### other

- skills: add manim-composer, manimce/manimgl best practices, text-to-speech; update manifest
- Merge pull request #54 from MoizIbnYousaf/cursor/thermo-repo-pass2-ccd8
- Merge pull request #53 from MoizIbnYousaf/cursor/thermo-repo-quality-ccd8
- Merge PR #52: feat(plan): OpenSEO backend-awareness + onboarding handoff (OpenSEO S5: native feel)
- Merge PR #51: feat(studio): Pulse SEO readiness card + /api/seo/status bridge + self-host docs (OpenSEO S4)
- Merge PR #50: feat(seo): mktg seo command group: binding, named readiness, keyword sync contract (OpenSEO S3)
- Merge PR #49: feat(skills): adapt 7 OpenSEO workflow skills + Backend Selection rewiring (OpenSEO S2)
- Merge PR #39: Dogfood: utilize offline marketing skills into a real GTM pack
- Merge PR #48: fix: thermo-review follow-ups + simplify pass
- Merge PR #47: feat(cli): portable mktg route + dashboard JSON-only + studio resolve doctor check (M4)
- Merge PR #46: feat(catalog): research_adapters capability + mcp block + openseo catalog (OpenSEO S1) + sync/status honesty
- Merge PR #45: feat(publish): per-item status truth enum + Studio label parity (M3)
- Merge PR #44: feat(cli): one-shot activation envelope + rich prerequisites with --strict (M2)
- Merge PR #43: feat(cli): honest run lifecycle: event loaded|completed, --complete/--writes/--result (M1)
- Merge PR #42: ci(studio): run studio tests + typecheck in CI; fix time-of-day funnel flake
- Merge branch 'cursor/catalog-research-capability-ccd8' into cursor/portable-route-ccd8
- Merge branch 'cursor/publish-truth-enum-ccd8' into cursor/catalog-research-capability-ccd8
- Merge branch 'cursor/catalog-research-capability-ccd8' into cursor/portable-route-ccd8
- Merge branch 'cursor/publish-truth-enum-ccd8' into cursor/catalog-research-capability-ccd8
- Merge branch 'cursor/run-with-context-ccd8' into cursor/publish-truth-enum-ccd8
- Merge branch 'cursor/honest-run-lifecycle-ccd8' into cursor/run-with-context-ccd8
- Merge pull request #38 from MoizIbnYousaf/cursor/add-axi-router-skill-6c0e
- Merge pull request #37 from MoizIbnYousaf/cursor/add-exa-agent-skills-6c0e

### Notes written before the 0.7.0 release

#### fix

- **`mktg init` cold-start: bundled install is now the default** (was: delegate to `ai-agent-skills` whenever it was on PATH). The delegation sparse-cloned the public registry from GitHub (80s+ cold start) and could install a stale skill set when the registry lagged this package. Bundled direct install is sub-second and always version-correct. Set `MKTG_USE_AI_AGENT_SKILLS=1` to opt back into registry delegation.


#### feat

- add `/axi` skill: main AXI ([axi.md](https://axi.md)) catalog router (same role as `/cmo` for marketing). Routes GitHub → `gh-axi`, browser → `chrome-devtools-axi`, plus community AXIs; ships the 10 principles, prefer-AXI vs MCP decision tree, build/review checklist, and benchmark snapshot. Upstream provenance from `kunchenguid/axi`.
- `mktg doctor` optional CLI checks for `gh-axi` and `chrome-devtools-axi`.
- `/cmo` ecosystem + disambiguation hand off GitHub/browser/tool-interface questions to `/axi`.
- Port [exa-labs/agent-skills](https://github.com/exa-labs/agent-skills) as first-class mktg skills: `exa-search`, `exa-contents`, `company-research`, `lead-generation`, `build-with-exa` (with `build-with-exa/references/`).
- Ship root `.mcp.json` for Exa MCP (search + fetch + advanced + agent tools); `EXA_API_KEY` on skill manifest surfaces via `mktg doctor`.
- Wire Exa into `/cmo` routing + disambiguation, ecosystem/recency/safety rules, and all research/review agents.
- `mktg run` lifecycle (#43): bare `mktg run <skill>` logs `event:"loaded"`; `--complete --writes <paths> --result success|failure` logs `completed`. `mktg plan` / `mktg status` / dashboard count `completed` events only. `--with-context` returns the activation envelope; `--strict` fails on missing prerequisites.
- `PublishItemStatus` enum (`queued-local | draft-external | sent | written-file | failed | skipped`) as the per-item publish truth; `postType` emitted per item.
- Catalog contract gains `research_adapters` + `mcp` blocks; register the `openseo` catalog (SEO data plane, `OPENSEO_MCP_URL` / `OPENSEO_API_KEY` readiness): 2 catalogs now.
- Add 7 `openseo-*` skills (project-setup, keyword-research, keyword-clustering, competitive-landscape, competitor-analysis, link-prospecting, coach) plus the `openseo` router skill; root `.mcp.json` ships an `openseo` MCP server entry.
- `mktg route "<request>"`: deterministic manifest-trigger routing without a model; `mktg dashboard` deprecated for humans in favor of `mktg studio` (JSON only); `mktg doctor` studio check.
- `mktg seo` (#50-52): `status` (readiness snapshot), `link-project` (`.seo/openseo.json` binding, `--confirm` only when relinking to a different project), `sync-keywords` (atomic OpenSEO Sync section in `brand/keyword-plan.md`), `open`. Studio `GET /api/seo/status` + Pulse SEO readiness card; `mktg plan` emits `seo-link-project` / `seo-connect-openseo` tasks; `/mktg-setup` hands off to `/openseo-project-setup`.
- Add `text-to-speech` (ElevenLabs voiceover/narration, reads `brand/voice-profile.md`), `manim-composer`, `manimce-best-practices`, `manimgl-best-practices` skills; `/cmo` routes voiceover/narration and explainer/math-animation requests to them.
- `src/cli.ts` HELP lists `route`, `seo`, `release`, and `--input`.

#### Agent contract (breaking where noted)

- JSON output is **compact by default** (one line, fewest tokens); `--pretty` opts into 2-space indentation for humans.
- Success envelopes now carry `help[]`: the next-step hints an agent should read. Selectable via `--fields help`; a payload with its own `help` key is never clobbered.
- Bare `mktg` renders a home view (health, brand summary, next actions) instead of dumping raw help.
- New `mktg setup`: installs a Claude Code `SessionStart` hook (`mktg status --fields health,brandSummary,nextActions --json`) so every session starts with ambient marketing context. Idempotent (`changed:false` on re-run), project-scoped by default, `--global` and `--dry-run` supported.
- **BREAKING** `mktg ship-check` returns `verdict: pass | warn | block` plus an `icon` field (🟢/🟡/🔴). Exit 0 for `pass` and `warn` (was 1), exit 4 for `block` (was 2). `block` returns the FULL report as data (`blockers[]`), not an error envelope.
- **BREAKING** `mktg publish` `UNSUPPORTED_FLAG` (flag exists but the selected `--adapter` does not support it) is exit 2 `invalid args` (was 6 `not implemented`); suggestions list the adapters that do support it.
- `mktg skill check-upstream` gains `--dry-run` (returns the plan: `dry_run:true`, `skills[].script`, `source_count`, with zero network). Detected drift now exits 0 (`ok:false`, `summary.drifted`, `skills[].in_sync:false`): drift is a finding, not a process failure. New `summary.errored`; exit 2 only when EVERY script crashed.
- Bare `mktg compete` is now `list` (offline watch list: `urls[]`, `total`, `help[]`); the network scan stays behind `mktg compete scan`.
- **BREAKING** Unrecognised flags return `UNKNOWN_FLAG` (exit 2) with a `Did you mean` hint instead of being silently ignored. Bad `--fields` paths return `UNKNOWN_FIELD` (exit 2).
- `mktg list` / `mktg catalog list` return **minimal default items** (`{name, category, tier, installed}` / `{name, version_pinned, license, configured, capabilities}`); `--verbose` restores the full entries.
- `mktg schema` (bare) returns a compact command index; `--full` returns output maps, examples, vocabulary, and every subcommand schema.
- `mktg doctor` returns `summary {total, passed, warned, failed}` + `summaryText` alongside the checks.
- `docs/EXIT_CODES.md` documents the findings-vs-failures split (exit 0 with a signal in data).

#### Skills, scripts, and Studio

- `higgsfield-generate` reads `brand/creative-kit.md` (written by `/visual-style`) so generation inherits brand visual context.
- `scripts/check-brand-io.ts` + `tests/manifest-brand-io.test.ts`: verify every skill's declared `reads`/`writes` brand files match `skills-manifest.json`.
- `/cmo` skill routing table gains rows and disambiguation entries for the new commands and namespaces.
- Studio API: `GET /api/plan`, `GET /api/plan/next`, `GET /api/compete` (watchlist), plus the Content tab war-room view.

#### refactor

- Split `src/commands/publish.ts` into `src/core/publish/postiz/{client,markers,media,adapter,admin}` (barrel `src/core/publish/postiz/index.ts`); the command file no longer re-exports Postiz internals. Studio `lib/postiz.ts` imports the same client: one Postiz client, no drift.
- Split skill lifecycle into `src/core/skill-*.ts`; canonical `flagValue`/`flagValues` in `src/core/args.ts`.
- `wrapRoute` rate limiting is perimeter-only (no double-counting on nested routes).

#### fix

- SSRF: `fetchWithSizeCap` follows at most one redirect hop and re-validates the target host (private/loopback targets and second hops are rejected). Covered by `tests/url-validation-redirect.test.ts`.
- `mktg skill graph` no longer crashes on skills outside the five layers (new skills mapped to `execution`/`creative`).
- Studio post-composer buckets `postType` on the CLI vocabulary (`schedule`, `update`), so scheduled publishes are no longer reported as drafts.

#### counts

- 58 → 76 skills (2 orchestrators `/cmo` + `/axi`, Exa quintet, 8 OpenSEO skills, text-to-speech + 3 manim skills); 1 → 2 catalogs (postiz, openseo); 21 → 24 commands (`route`, `seo`, `release`, `ship-check`, `setup`).

## v0.6.0

### feat

- add `seo-machine` skill: end-to-end organic-traffic engine that ships programmatic landing pages (alternatives, comparisons, use-cases, playbooks) on a persistent multi-phase roadmap (`docs/seo-machine.md`). Two modes auto-detected; Initialize / Resume. Stack-native (Next.js, Astro, Rails+Inertia, markdown fallback).
- add `off-page-seo` skill: backlink + outreach target list generator (directories, listicles, guest-post candidates) with Recipe F referring-domains research. Pairs with the new `mktg-backlink-prospector` agent.
- add `mktg-backlink-prospector` agent: parallel research sub-agent. 6 agents total now (3 research + 1 backlink prospector + 2 review).
- Exa-native research stack: 7 recipes in `seo-machine/references/exa-recipes.md` + 4 compound recipes in `api-stack-recipes.md` (pain-point cluster discovery, OSS competitor teardown, outreach prospect discovery, newcomer surveillance). Ahrefs demoted to a paid-precision footnote, not chained in.
- `/cmo` Playbook #9 (SEO Authority Build) forked into Path A (short-horizon authority push) + Path B (programmatic sprint via seo-machine) with 5 sub-playbooks: weekly maintenance loop, post-launch ignition, AI overview chase, /for/ persona discovery, seasonal replanner.
- DR-cap heuristic + 3-tier confidence labels (`high|medium|estimated`) added to `keyword-research` output schema.

### update

- `competitor-alternatives`: mandatory honesty section (3 honest tradeoffs where the competitor wins) + Anti-Pattern explaining WHY.
- `seo-audit/references/schema-templates.md`: per-page-type schema requirements table.
- `ai-seo`: "Playbook pages = AI-citation surface" section.
- `seo-content`: prioritization cross-reference to seo-machine's publishing order.
- `brand-voice`: new `references/honesty-as-positioning.md`.
- `brand/SCHEMA.md`: `positioning.md` gains Anti-Positioning + Concrete Differentiators required sections.
- `AGENTS.md`: Long-Arc Phase Persistence pattern + Reference-Implementation Traceability convention.

### counts

- 56 → 58 marketing skills (1 orchestrator + 57 playbook skills).
- 5 → 6 agents.

## v0.5.7

### feat

- chrome cleanup, IA consolidation, Pulse rebuild, primitives unification, perf hardening
- shared manifest sync, skill count single-source, tarball strip
- localhost-only studio API with token auth

### fix

- strip em-dashes from launcher banner comments
- cmo orchestration cleanup, frontmatter normalization, archetype schema
- kill silent error swallow, fix success screen lie, clean up demo seed

### docs

- bump stale '51 skills' anti-pattern callout to 56

### test

- add lane 7 lighthouse + bundle assertions report
- real end-to-end coverage across 9 lanes

## v0.5.6

### feat

- auto-install @higgsfield/cli alongside marketing-cli
- add 3 Higgsfield skills (generate, soul-id, product-photoshoot) + chain in CLI

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.4] - 2026-05-03

### Added

- `mktg update --check` and `mktg update --upgrade` flags. The first does a read-only
  comparison of installed vs. npm-latest. The second runs the upgrade with EACCES
  handling and clear sudo guidance.

### Fixed

- **First-launch cold boot is fast and quiet.** TypeScript now ships in the
  published tarball, so Next.js no longer auto-spawns pnpm install + ~30 lines of
  noise on the first `mktg studio` invocation. New users see a friendly banner +
  go straight to "Ready in Xs."
- **Sudo installs work correctly.** When users `sudo npm i -g marketing-cli`, the
  postinstall now detects `SUDO_USER`, resolves the real user's home directory,
  copies skills + agents there (not `/var/root/.claude/`), and chowns the files
  back to the user. Silent breakage on sudo paths is gone.

### Internal

- studio/package.json declares `pnpm.onlyBuiltDependencies` so the
  "Ignored build scripts: unrs-resolver" warning no longer prints on cold boot.

## [0.5.3] - 2026-05-03

### Changed

- **`/mktg-setup` Step 1 splits identity into two AskUserQuestion calls.** Step 1a asks the setup mode ("From a URL", "Local conversational setup", or "Pre-launch / open source / personal brand"); Step 1b captures the URL only when the user picks the URL path; Step 1c captures a one-sentence description on the local/pre-launch paths. The URL is passed straight to `mktg init --from <url>` without wizard-side validation: the CLI is the single source of truth for URL handling. The local path stays end-to-end functional with no URL required.
- **`brand/cmo-preferences.md` Identity schema** now records `Setup mode: from-url | local | pre-launch`, plus `URL: <captured URL>` when the mode is `from-url`. `/cmo` and Studio read these fields the same way they read every other preference: no schema migration needed for users on the prior shape; the new fields appear on next setup-or-edit.

### Internal

- No CLI code changes. SKILL.md only: frontmatter, `allowed-tools`, and `skills-manifest.json` triggers are untouched, so the manifest test (`bun test tests/manifest.test.ts`) continues to pass.

## [0.5.2] - 2026-05-03

### Changed

- **README rewritten around the new first-run wizard.** Quick Start now reflects the actual zero-install path: `npm i -g marketing-cli` then `/cmo`, which auto-routes to the 4-question wizard. No more `mktg init` step to remember: it's covered by the wizard's foundation flow.
- **npm package description updated** to advertise the wizard, the correct skill count (51), and the Studio (beta) flag, matching the rest of the package's surface.

### Internal

- No code changes: release-readiness polish ahead of the public repo flip.

## [0.5.1] - 2026-05-03

### Added

- **Studio (beta) opt-in question** in the first-run wizard. `/mktg-setup` is now a 4-question flow : identity, posture, distribution, Studio. The Studio question is flagged as beta and asks whether the user wants the dashboard auto-opened. The choice is recorded as `studio_enabled: yes|no` in `brand/cmo-preferences.md`.
- **`/cmo` respects `studio_enabled` on every activation.** If the user opted out, `/cmo` never auto-launches `mktg studio` from foundation flows or recommendations: the user can still launch manually. If they opted in, Studio auto-opens at the end of foundation work and when they ask to "show the dashboard." Returning users without a preferences file get a conservative default (no auto-launch) until they record one.

### Changed

- Wizard step count: 3 → 4 (Studio question added between Distribution and Write Preferences).
- `cmo-preferences.md` schema: new `## Studio` section with `studio_enabled` field.

## [0.5.0] - 2026-05-03

### Added

- **First-run conversational setup wizard (`/mktg-setup`).** Brand-new skill that fires automatically the first time a user invokes `/cmo` in a fresh project. Three AskUserQuestion calls (identity (URL or sentence), posture (aggressive launch / steady authority / founder-led / product-led growth), and distribution preferences) then writes the answers to `brand/cmo-preferences.md` and hands off to `/cmo`'s foundation flow which spawns the 3 research agents in parallel. The skill records a small set of decisions as a persistent contract (the runtime brain) instead of trying to fill every brand file inline.
- **`brand/cmo-preferences.md`**: new persistent file recording the user's posture and distribution preferences. `/cmo` reads it on every activation and uses it to shape skill prioritization (e.g., `aggressive-launch` posture pushes `launch-strategy` and `startup-launcher` to the front of the queue).
- **`/cmo` first-run detection.** Activation flow now checks for `brand/cmo-preferences.md` and routes to `/mktg-setup` automatically when missing. Returning users with populated brand files but no preferences file get a one-time suggestion to record posture for sharper downstream prioritization.

### Changed

- Skill count: 50 → 51 (added `mktg-setup`). Manifest, postinstall, and skill registry updated.
- `SkillRoutingEntry.precedence` type extended to include `"first-run"` so the wizard can declare itself as the very first step in any new project's marketing flow.

## [0.4.0] - 2026-05-03

### Added

- **Single-package monorepo.** `mktg-studio` is now folded into `marketing-cli` as a workspace member at `studio/`. One `npm i -g marketing-cli` installs the CLI and the Studio dashboard together; `mktg studio` boots the bundled Next.js + Bun API surface with no second install. Brand memory under `brand/` continues to persist locally across sessions and now drives both the CLI and the dashboard from the same source of truth.

### Fixed

- **Tightened the published file allowlist.** The npm tarball's `files` array is now an explicit, granular allowlist of exactly what ships, and a `studio/.npmignore` is shipped as defense-in-depth. Prevents stray repo content from being pulled into future tarballs.

### Internal

- Scrubbed internal agent codenames from source comments.
- Added `_drafts/` to `.gitignore` so local verification reports stay out of the repo.

## [0.3.2] - 2026-05-01 (public launch)

### Added

- **Studio dashboard bundled inside the marketing-cli tarball.** The `studio/` workspace member (Next.js dashboard + Bun API) ships in the same npm package as the CLI, so `npm i -g marketing-cli` installs the agent surface and the dashboard surface together. `mktg studio` resolves the in-repo `studio/` subfolder first; sibling-checkout, `MKTG_STUDIO_BIN`, and `mktg-studio` on PATH remain as local-dev fallbacks. No second install command, no separate npm package.
- **Public-launch assets**: `banner.svg` and `explainer.gif` regenerated against the current 50-skill / 5-agent / 20-command surface; launch video re-rendered from the same source-of-truth.

### Changed

- **Root narrative pivot to single-package framing.** `README.md`, `CLAUDE.md`, `AGENTS.md`, and `CONTEXT.md` rewritten so the story is one npm package with two surfaces (CLI for the agent, Studio for the human) instead of the prior two-package framing. README hero tightened, `(TBD)` columns dropped, repo-layout table reframed around `Launched via` rather than `Published as`.
- **Studio-side docs** (`studio/README.md` and `studio/docs/**`) updated to match the bundled-package framing so the CLI and Studio docs read as one coherent product.
- **Repo metadata + community files** prepared for the public flip: `package.json` description, keywords, repository links; `LICENSE`, `CONTRIBUTING.md`, and `SECURITY.md` reviewed and tightened; GitHub repo description and topics aligned with the launch positioning.

### Documentation

- **Sync test counts to live state.** README test badge + 3 prose mentions and CONTRIBUTING bumped from `2,586 tests across 94 files` to `2,599 tests across 96 files`. Counts had drifted ~13 tests behind reality between the 0.3.0 launch and this audit.
- **Drop dead `privacyPolicyURL` from `.codex-plugin/plugin.json`** so the plugin manifest no longer points at a 404. Will be reinstated when an actual privacy page ships.
- **`SECURITY.md`**: add a Disclosure history section documenting the 2026-04-16 commit `2f952f4` that briefly committed Next.js preview-mode keys inside a `website/.next/` build cache. Keys were reverted in `91794de`, are dead build artifacts for a `website/` subdir that was never deployed under those keys, and remain in git history only. No service was ever protected by them; no rotation required.

### Other

- Defensive `.gitignore` polish: add `*.pem`, `*.key`, `id_rsa*`, `secrets/`, `credentials.json` so accidental drops never get tracked.

## [0.3.1] - 2026-04-25

### Fixed

- **Global npm install now installs Claude skills and agents.** `npm install -g marketing-cli` runs a best-effort postinstall that copies the 50 bundled skills into `~/.claude/skills/` and the 5 bundled agents into `~/.claude/agents/`. `mktg init` remains the project bootstrap step for `brand/` memory and health checks.

### Tests

- Added a postinstall regression test that runs the installer with an isolated `HOME` and verifies all 50 skills plus 5 agents are written to disk. Full suite: 2586 pass / 0 fail (verified 2026-04-25).

## [0.3.0] - 2026-04-21 (launch)

### Added

- **`mktg studio` command**. A thin top-level wrapper that boots the mktg-studio dashboard (Bun API on `:3001` + Next.js on `:3000`) with live-tagged streaming, `--open` to autolaunch the browser, `--help` flag, `.env.local` loading. Adds a single install path: `npm i -g marketing-cli` then `mktg studio`. Real-spawn E2E tests cover the happy path + port collision + help output.
- **`mktg verify` command**. One CLI invocation runs every real-data E2E suite against the running studio + returns a structured pass/fail report. Supports `--json`, `--dry-run`, `--suite=<name>`, `--fields=`. Used by the launch-day pre-flight checklist.
- **`mktg ship-check` command**. Aggregated go/no-go verdict computed live from mktg doctor + studio /api/health + open P0 count + latest audit artifact baselines. Structured output so CI + launch ops can gate a release on it.
- **`mktg cmo` command**. Headless `/cmo` spawn via `claude -p`. Lets tooling + tests drive a /cmo session programmatically without opening an interactive Claude Code window. Unlocks the (10-min /cmo live soak) at production scale.
- **/cmo upgraded in three passes**:
  - Pass 1: mktg-studio integration, monorepo sibling rules, two new playbooks, `mktg studio` routing
  - Pass 2: full route audit + firecrawl routing row + 3 disambiguation rules
  - Pass 3: E0-E4 ecosystem-readiness axis (studio-offline, SSE-drop, postiz-rate-limit error-recovery branches)
  - 5th studio verb `schema-fetch` added so /cmo can self-discover route shapes without out-of-band docs

### Changed

- **Component counts bumped to 20 CLI commands** (was 16 in 0.2.0). `CLAUDE.md`, `AGENTS.md`, `CONTEXT.md`, and `README.md` all reflect the current surface. Test count: 2584 pass / 0 fail (verified 2026-04-23).

### Tests

- **Real-spawn E2E for `mktg studio`** covers the launcher end-to-end (spawns Bun + Next.js, probes health, cleans up on exit).
- **Agent DX 21 / 21 re-verified** post-studio + post-/cmo upgrade. All seven axes × three tiers still pass with live curl receipts against the current CLI surface.

### Known at launch

- `mktg studio` subcommand requires `marketing-cli@0.3.0+`. Users on older globals need `npm i -g marketing-cli@latest`. Tracked as a pre-flight item in the launch checklist.

## [0.2.0] - 2026-04-15

### Added

- **Upstream catalogs**: a new first-class concept for integrating OSS projects mktg builds on top of. Parallel to `skills/` and `agents/`. Shipped with the `postiz` catalog (social scheduling, 30+ providers).
- **`mktg catalog` command** with subcommands `list`, `info <name>`, `sync`, `status`, `add <name>`. Full DX treatment: `--json`, `--dry-run`, `--fields`, `--confirm`, schema entry, typed `CommandResult`.
- **Postiz publish adapter** (`mktg publish --adapter postiz`): raw-fetch REST API integration, two-step flow (resolve integrations → post drafts), per-campaign sent-marker dedupe at `.mktg/publish/<campaign>-postiz.json`. No `@postiz/node` dependency (AGPL firewall).
- **`--list-integrations` flag** on `mktg publish`: queries connected providers via the adapter, returns structured list for skill "On Activation" feature detection.
- **`postiz` skill** (`skills/postiz/SKILL.md`): agent-facing entry for platform-scoped distribution ("post to linkedin", "post to reddit", "post to bluesky", "post to mastodon", "post to threads", "schedule via postiz"). Zero trigger collisions with existing skills.
- **`catalogs-manifest.json`**: registry for upstream catalog entries, shipped in the npm package.
- **`/cmo` upgraded to end-to-end orchestrator**: full coverage of all 50 skills, 5 sub-agents, 10 named multi-skill playbooks (Full Product Launch, Content Engine, Founder Voice Rebrand, Conversion Audit, Retention Recovery, Visual Identity, Video Content, Email Infrastructure, SEO Authority Build, Newsletter Launch), L0–L4 progressive enhancement ladder, full `mktg` command reference, brand-file-to-skills reverse index, error recovery + degraded-mode playbook, quality gate integration (`ai-check`, `editorial-first-pass`, `mktg-content-reviewer`, `mktg-seo-analyst`), multi-project awareness, learning loop via `mktg plan --learning`.

### Changed

- **Revised `CatalogEntry` type**: stress-tested against cal.com + listmonk. Uses `capabilities: {publish_adapters, scheduling_adapters, email_adapters}` rather than a flat `adapters: string[]`, `transport: "sdk" | "http"` with nullable `sdk_reference`, and a generalized `auth: {style, base_env, credential_envs[], header_format}` supporting bearer / basic / oauth2 / none.
- **Extended `PublishItem.metadata`**: now `Readonly<Record<string, string | readonly string[] | undefined>>` to support postiz's `providers: string[]` handoff and future catalog adapters.
- **`getNestedValue` (src/core/output.ts)**: now walks arrays, enabling `--fields` traversal of nested arrays like `catalog list --fields catalogs.name`. Fixes a previously flagged audit gap.
- **Publish adapter registry now first-class**: `BUILTIN_PUBLISH_ADAPTERS` exported from `src/commands/publish.ts` for load-time collision detection in `src/core/catalogs.ts`. Catalogs that declare overlapping adapter names fail with `CATALOG_COLLISION` at load time.
- **`social-campaign` Phase 5**: extended with conditional postiz routing. Typefully path (Case A) preserved verbatim for users without postiz; Postiz path (Case B) activates when the catalog is configured. Zero behavior change for existing users.
- **CLAUDE.md / AGENTS.md / CONTEXT.md / README.md**: new "Upstream Catalogs" section (distinct from Ecosystem), Drop-in Catalog Contract (parallel to Skill + Agent contracts), `mktg catalog` usage patterns, and bumped component counts across the board: 50 skills / 16 commands / 1 upstream catalog.
- **Stale test counts replaced**: `cli.test.ts`, `cli-updated.test.ts`, `json-output-contract.test.ts` switched from hardcoded `toHaveLength(15)` / `toHaveLength(49)` to `toBeGreaterThanOrEqual` per the project's "never hardcode counts" testing convention.

### Security

- **AGPL firewall**: `package.json` test asserts `@postiz/node` is never added as a dependency in any of `dependencies`, `devDependencies`, `peerDependencies`, or `optionalDependencies`. A separate test asserts no source file imports or requires from `@postiz/node`. Mktg stays MIT-clean while integrating with an AGPL-3.0 upstream via REST API.
- **License allowlist on catalog load**: `loadCatalogManifest` rejects catalogs that declare a copyleft license (AGPL, GPL, LGPL) unless `transport === "http"` AND `sdk_reference === null`, enforcing the network-boundary model at load time.

### Tests

- **+106 new passing tests** across 4 new integration files (`catalog-command.test.ts`, `catalog-manifest.test.ts`, `postiz-adapter.test.ts`, `postiz-idempotency.test.ts`). Baseline moved from 2373 → 2479 pass / 0 fail / 14,153 expects / 87 test files.

## [0.1.1] - 2026-04-13

### Fixed

- `mktg init` now succeeds in non-TTY shells (e.g., `npm i -g marketing-cli && mktg init`) by auto-deriving defaults instead of returning `MISSING_INPUT`.
- `DOCS` URLs in `src/core/errors.ts` no longer point at `github.com/moizibnyousaf/mktg` (404). Anchors resolve against the real repo paths (`docs/skill-contract.md`, `brand/SCHEMA.md`, `README#commands`).
- `MKTG_X_AUTH_TOKEN` and `MKTG_X_CT0` docs links in `mktg doctor --json` now point at `skills/mktg-x/SKILL.md`.
- Three pre-existing failing `CLAUDE.md consistency` tests removed. The brittle prose-substring asserts were replaced with the manifest-driven coverage that already existed in the suite. Full test run: 2372 pass / 0 fail.
- Stale skill count ("46 skills") in `package.json` description; now matches the manifest (49).

### Changed

- Added `src/constants.ts` with a single `GITHUB_REPO_URL` constant so future repo renames touch one file.

## [0.1.0] - 2026-03-13

### Added

- Initial public release
- 14 CLI commands: `init`, `doctor`, `status`, `list`, `update`, `schema`, `skill`, `brand`, `run`, `context`, `plan`, `publish`, `compete`, `dashboard`
- 49 marketing skills across 9 categories
- 5 research and review agents
- Brand memory system (10 compounding brand files)
- Skill lifecycle management (dependency DAG, freshness, versioning)
- Integration checks for third-party skills (Typefully, Resend)
- Schema introspection (`mktg schema --json`)
- `/cmo` orchestrator skill with routing table and disambiguation
- Parallel foundation research (3 agents: brand, audience, competitive)
- 1,400+ tests with real file I/O (no mocks)
- GitHub Actions CI (test + typecheck on PR)
- Marketing website (Next.js)
