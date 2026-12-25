mktg and Marketing Studio in Blood.

## Folders

- `ground/`: the only place that calls C or uses `regex` and `time`: files, folders, locks, time zones, JSON as JavaScript writes it, patterns, Unicode, hashes, SQLite, HTTPS, other programs, embedded files.
- `core/`: the rules. Prints nothing and knows no HTTP. `core/` itself is the store in `marketing.db`, `core/files/` is what a project keeps in files, `core/words/` is how copy is checked, `core/send/` is what sending stands on: accounts, the outbox, the record of a yes, one way to call a platform.
- `mktg/`: the one program: the command, and with `mktg studio` or under the name `mktg-studio` Studio. `server/`: what Studio answers. `app/`: the native window. `try/`: proofs of single things, and `try/walls/`, what Blood does wrong today.
- Nothing here reads a file outside of this folder while it is checked, tested, built or run. Its assets live here: `core/tables/`, `core/words/slop-sans.woff2`, `app/icon.png`, `server/in-page.js`, and the packs that a program carries inside (`mktg/inside.pack`, `mktg/package.pack`, `server/api.pack`).

## Rules

- A function of `core` fails with `core.Refusal` and nothing else. What it uses stands in its `needs`; a test gives its own layers.
- Every change of the store runs in `core.change`. A test of a decision asks the store afterwards.
- A command returns `mktg.output.Done` and never prints. An address of the server calls one function of its own file.
- HTTPS, hashes that guard something and the database come from the system, through `ground`. Never `pkg/tls` or `std.crypto`.
- What is not built says so: `core.not_built`, exit 6.
- Never edit an outside test to make a part here pass.

### A file that others may change too

- Never read a file, change the text and write it back on your own. One file: `ground.files.change(path, owner_only, { now => .Put { … } })`. Several that belong together: `core.project.in_turn(root, file, dry, { => … })`, where `file` is the one that names the others, and `core.project.write_all` inside it. One more line at the end: `core.project.add_line`.
- `now` is `.None` only when the file is not there. A file that cannot be read, or that is broken, is refused and stays as it is: `core.project.read_text`, `core.project.read_json`, `core.project.no_json`.
- A lock with a name of its own: `core.project.Turn { lock, busy }` in a project, `ground.files.Turn` elsewhere. Keep lock names stable across versions so concurrent `mktg` processes share the same lock on a project.
- A secret of this computer: `ground.files.secret`. What must be there once, or not at all: `ground.files.write_new`, `write_new_bytes`.

### A file whose name came from outside

- Open it with `core.inside.find` and `core.inside.open` (content, media, brand), or with `ground.inside.open` (a file at one fixed place of the project). Both open once through `ground.files.open_where`, look where the open file really lies, and answer what is open.
- Read from that one: `o.part`, `ground.files.all_of`. Never check a name and then read the name. A file for a browser goes through `server.films`, piece by piece, whatever its size. A file that goes out: `core.calls.Send.File`, or a `ground.web.Part`, which read it from the disk in pieces.

### What goes out, and what costs money

- One door each. The accounts: `core.accounts`. The outbox: `core.sending`, where `adding`, `mine` and `sending_to` are the three turns that keep two programs apart. The record of a yes: `core.yes`. A platform or a paid source is asked with `core.calls.Ask` and nothing else.
- `Ask.go` answers one of four things, and only `NoAnswer` leaves it open whether something is out. `core.calls.failure` makes of it what it means for a post: a sure no, or `MayBeOut`. Never turn the second into the first, and never send again after it before somebody has looked.
- Whoever sends writes `Sending` down first (`Mine.change`). A program that was killed leaves that mark, and the next one asks a person.
- A key is a `std.Redacted`. It comes out in `Account.key` and in `Reply.key_at`, and goes into a header or a body from there. `core.calls.Keys` knows each one and takes it out of whatever is said; for one that somebody has just typed there is `core.calls.keyless`.
- A platform is one implementation of `core.platforms.Platforms`. It knows nothing about the outbox. A test puts its own in the place, and reaches nobody.

### Which thread does it

- One thread answers everybody, so nothing on it may wait. An address stands in one list of `server/addresses.blood`, and the list decides: `here` (the store, small files), `first` (what stops a post: the store at once, and only the rest on a worker), `yes`, `folders` (big folders, and every file that is changed), `outside` (starts `mktg`, asks the outbox, a platform or a service). `server.table` puts the answer in the row of the address.
- `here` has only the services in `server.addresses.Here`. If your function does not compile there, it needs another list; do not add a service to `Here`. `std.sys.Process` in `needs` means that it may wait for its turn at a file.
- What stops a post never waits for a worker and is never refused for the number of calls. `server/lanes_tests.blood` holds every other worker and asks.
- The database: one connection for each thread, `core.tables.Kept`. A file, a service or a program is never asked inside `core.change`.
- Whoever hands posts over claims the time first: `server.claims.hold`. What a claim left behind is looked up and never sent again.

### An error is a decision

- Not there and cannot be read are two answers. `core.disk.text` and `core.disk.names` refuse the second. `text_or_none`, `json_or_null` and `names_or_none` are for lists where one bad file may not hide the others, and never before a write.
- No `.ok()`, `?? ()`, `let _ =` or `catch { … => default }` without a sentence there that says why nothing is lost. The usual reasons have a function already: `ground.files.clear` (a file of ours to tidy away), `core.activity.note` (a line whose loss harms nobody), `core.sql.back`, `ground.js.or_null` (text of somebody else), `ground.js.ours` (text we wrote ourselves; it stops when that is broken).
- A word in the store that this version does not know belongs to a newer one. It reads as "may be out, look there", hides no other post, and is not written over: read it with `core.posts.word`, never `?? .Failed`. What the outbox of this computer says is read in one place, `core/posts_outcome.blood`.

### JSON

- Give it a small struct with `@derive(std.Json)`: an answer goes out with `server.answer.of`, an event with `server.live.show`, a job with `server.jobs.queued`. A field that is JSON text already gets `@std.Json(raw: true)`. No quotes and braces put together by hand.
- JSON of somebody else is read with `core.shape`, and written back with everything in it that we do not know: `core.shape.with`, `core.shape.merged`.

- A table by names that somebody else chose (a file, an answer, a form) is `ground.by_name.ByName<V>`, which is used like a `Map`, or `std.BTreeSet<str>`. In a `Map<str, V>` names can be made that all fall together, and 50,000 of them take seconds. In `app/` it is `std.BTreeMap`.

## Checks

    export PATH="$HOME/.blood/bin:$PATH"      # 0.0.19, pinned in workspace.blood
    ./check.sh                                # all of the next three, with an empty home folder, and both programs built. `quick` builds nothing
    blood check                               # types, borrows, effects
    ./lint.sh                                 # nothing may come out
    blood test core                           # one package; a file or a name works too
    blood build mktg.main -o bin/mktg && ln -sf mktg bin/mktg-studio   # one program with two names
    blood build studio.main -o bin/studio                            # native Studio window

On Linux, running `blood` directly outside `./check.sh` requires sourcing `. ./linux-env.sh` inside `blood/` (selects the headerless paths when desktop headers are installed). Run `./prepare-renderer.sh` once online to cache static headless Cairo/Pango so subsequent builds work offline with `STUDIO_OFFLINE=1 ./check.sh` and link with zero X11, Wayland, or GPU dependencies (`ldd bin/studio`).

After editing any embedded pack (`mktg/inside.pack`, `mktg/package.pack`, `server/api.pack`) or `server/in-page.js`, run `sh blood/pack-stamps.sh --write` before `./check.sh` so Blood 0.0.19's C object cache rebuilds with the updated inputs.
