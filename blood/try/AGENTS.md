Small proofs of what mktg needs from Blood 0.0.19, one file a topic with its tests beside it. `learn help` runs each from outside.

- `blood test <file>` while you work; `blood check`, `blood lint` and `blood test` once at the end.
- `walls/` holds the smallest programs that show what Blood does wrong. Their tests say what it does today, so a test that fails there means the wall is gone.
- `refused/` holds what the compiler does not take, one file each. `blood check` there names them, a syntax error first and the others once it is gone.
- `session/` asks over HTTPS with NSURLSession, in Objective-C and through `pkg/objc`. `blood check` refuses seven definitions of `pkg/objc` there; `blood test` and `blood build` work.
- `page/` and `places/` expose standalone JSON stdio harnesses for `core.page_check` and direct platform senders (`blood build page.main -o bin/page`, `blood build places.main -o bin/places`).
