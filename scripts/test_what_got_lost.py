#!/usr/bin/env python3
"""Run it with: python3 scripts/test_what_got_lost.py"""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "skills" / "seo-content" / "scripts" / "what_got_lost.py"

OLD = """---
title: "Cold brew ratio 2024"
---
# Cold brew ratio

Use 80 g of coffee for 1 litre of water. We measured it on 1,200 cups.
Read [how fine to grind](/guides/grind-size "Grind") first, and [our beans][beans].

![A jar of cold brew](/img/jar.webp)

## How long it steeps

| Hours | Taste |
|---|---|
| 12 | light |
| 16 | round |
| 24 | bitter |

Bottles keep for 10 days. More on <https://harbor.example/storage>.

## Can I heat it?

1. Pour it.
2. Warm it to 60 percent.

```
# not a heading, and 999 is not a number of ours
```

[beans]: /shop/beans
"""

NEW = """# Cold brew ratio

Use 80 g of coffee for 1 litre of water. We measured it on 1200 cups.
See [our beans](/shop/beans/).

How long it steeps
------------------

| Hours | Taste |
|:--|--:|
| 12 | light |
| 16 | round |

Warm it to 60%.
"""


def run(old: str, new: str) -> str:
    with tempfile.TemporaryDirectory() as folder:
        for name, text in (("old.md", old), ("new.md", new)):
            Path(folder, name).write_text(text, encoding="utf-8")
        done = subprocess.run([sys.executable, str(SCRIPT), "old.md", "new.md"], cwd=folder, capture_output=True, text=True)
        assert done.returncode == 0, done.stderr
        return done.stdout


class WhatGotLost(unittest.TestCase):
    def setUp(self):
        self.said = run(OLD, NEW)

    def test_names_each_thing_that_is_gone_and_its_line(self):
        for line in (
            'line 7: /guides/grind-size "how fine to grind"',
            "line 19: https://harbor.example/storage",
            'line 9: /img/jar.webp "A jar of cold brew"',
            "line 13: hours | taste (3 rows) has 2 rows now",
            "line 21: Can I heat it?",
            "line 19: 10 in: Bottles keep for 10 days",
            "line 17: 24 in: 24 | bitter",
        ):
            self.assertIn(line, self.said)
        self.assertIn("links: 2 of 3 missing", self.said)
        self.assertIn("numbers: 2 of 8 missing", self.said)

    def test_what_was_only_written_another_way_is_still_there(self):
        for kept in ("/shop/beans", "1,200", "60 percent", "How long it steeps", "999", "2024", "not a heading"):
            self.assertNotIn(kept, self.said)

    def test_the_same_text_lost_nothing(self):
        said = run(OLD, OLD)
        self.assertNotIn("missing", said)
        self.assertIn("links: all 3 still there", said)

    def test_an_address_with_brackets_and_a_picture_in_a_link(self):
        said = run("[Crema](https://wiki.example/Crema_(coffee)) and [![Our bar](/img/bar.png)](/visit)\n", "Nothing.\n")
        for line in ("https://wiki.example/Crema_(coffee)", "/img/bar.png", "/visit"):
            self.assertIn(line, said)

    def test_a_file_that_is_not_there_is_said(self):
        done = subprocess.run([sys.executable, str(SCRIPT), "no-old.md", "no-new.md"], capture_output=True, text=True)
        self.assertEqual(done.returncode, 2)
        self.assertIn("cannot read no-old.md", done.stderr)


if __name__ == "__main__":
    unittest.main()
