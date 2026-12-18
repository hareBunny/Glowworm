import json
import unittest
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

from collect import publish, rank, unpack


class CollectorTests(unittest.TestCase):
    def test_beijing_daily_snapshots(self):
        with TemporaryDirectory() as folder:
            directory = Path(folder)
            for minute in (0, 59, 60):
                now = datetime(2026, 1, 1, 15 + minute // 60, minute % 60, tzinfo=timezone.utc)
                row = dict(title="话题", heat=str(minute), url="https://example.com/post")
                publish("weibo", [row], directory, now=now)
            history = directory / "history"
            first = json.loads((history / "2026-01-01/weibo.json").read_text("utf-8"))
            self.assertEqual(first["items"][0]["heat"], "59")
            self.assertEqual(first["items"][0]["url"], row["url"])
            self.assertEqual((history / "2026-01-02/weibo.json").read_bytes(),
                             (directory / "weibo.json").read_bytes())

    def test_keep_order_filter_and_deduplicate(self):
        rows = [{}, dict(title=" "), dict(title="0")] + [dict(title=str(i)) for i in range(14)]
        self.assertEqual([r["title"] for r in rank(rows)], [str(i) for i in range(10)])

    def test_adapters(self):
        items, _ = unpack("toutiao", {"data": [{"Title":"头条","Url":"https://www.toutiao.com/","HotValue":"1234"}]})
        self.assertEqual(items[0]["heat"], "1,234 热度")
        daily = {"updated_at":"2026-01-01 09:00:00", "news":[{"id":5,"title":"财经"}]}
        items, stamp = unpack("jin10", {"all":{"daily":daily}})
        self.assertEqual(items[0]["url"], "https://xnews.jin10.com/details/5")
        self.assertEqual(stamp.hour, 9)
        for source in ("weibo","zhihu"):
            items, stamp = unpack(source, {"id":source,"updatedTime":1000,"items":[{"title":"话题","url":"https://example.com"}]})
            self.assertEqual(stamp.timestamp(), 1)
            self.assertNotIn("heat",rank(items)[0])

    def test_preserve_previous(self):
        with TemporaryDirectory() as folder:
            directory = Path(folder)
            publish("weibo", [dict(title="话题")], directory)
            with self.assertRaises(ValueError):
                publish("weibo", [], directory)
            board = json.loads((directory / "weibo.json").read_text("utf-8"))
            self.assertEqual(board["provider"],"custom")
            self.assertEqual(board["items"][0]["title"], "话题")
