Small proofs of what mktg needs from Blood 0.0.19, one file a topic with its tests beside it. `learn help` runs each from outside.

- `blood test <file>` while you work; `blood check`, `blood lint` and `blood test` once at the end.
- `walls/` holds the smallest programs that show what Blood does wrong. Their tests say what it does today, so a test that fails there means the wall is gone.
- `refused/` holds what the compiler does not take, one file each. `blood check` there names them, a syntax error first and the others once it is gone.
- `session/` asks over HTTPS with NSURLSession, in Objective-C and through `pkg/objc`. `blood check` refuses seven definitions of `pkg/objc` there; `blood test` and `blood build` work.
- `places/` puts the senders in Blood behind today's command, so that its tests judge them: `blood build places.main -o bin/places`, then `try/places/judge.sh bluesky,x send/x.test.ts`. Build it again after each change: an old one fails for reasons that are gone. `PLAIN=1` before it gives the whole output of `bun test`. It goes when `publish` and `accounts` stand in Blood.
