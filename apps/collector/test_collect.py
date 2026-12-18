import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from collect import publish, rank


class CollectorTests(unittest.TestCase):
    def test_sort_filter_and_deduplicate(self):
        rows = [dict(title=str(i), comment="真实评论", likes=i) for i in range(14)]
        rows += [rows[-1], {}, dict(title="坏数据", comment="x", likes=True)]
        self.assertEqual([r["likes"] for r in rank(rows)], list(range(13, 3, -1)))

    def test_preserve_previous(self):
        with TemporaryDirectory() as folder:
            directory = Path(folder)
            publish("weibo", [dict(title="话题", comment="评论", likes=1)], directory)
            with self.assertRaises(ValueError):
                publish("weibo", [], directory)
            board = json.loads((directory / "weibo.json").read_text("utf-8"))
            self.assertFalse(board["sample"])
            self.assertEqual(board["items"][0]["title"], "话题")
