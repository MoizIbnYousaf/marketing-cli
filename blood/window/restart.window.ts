// The crash driver must settle every pending Door call, even when the child
// cannot finish a reply. Never accept an old reply after the window restarts.
import { expect, test } from "bun:test";
import { Window } from "./window";

test("killing a window ends an in-flight request and the next window starts cleanly", async () => {
  const win = await Window.open();
  try {
    const pending = win.times(Array.from({ length: 50 }, () => [3, 0, 160, 160]))
      .then(() => "unexpected success", (e: Error) => e.message);
    await win.kill();
    expect(await Promise.race([pending, Bun.sleep(1500).then(() => "stalled")])).toContain("The window is gone");
    await win.run();
    expect((await win.seen()).told.window.why_down).toBe("");
  } finally { await win.stop(); }
}, 30000);
