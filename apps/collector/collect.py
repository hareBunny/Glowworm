"""Read authorized JSON feeds and publish one atomic snapshot per platform."""
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "data"
SOURCES = ("toutiao", "jin10", "weibo", "zhihu")


def rank(rows):
    if not isinstance(rows, list):
        raise ValueError("expected a JSON array")
    unique = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        title, comment, likes = (row.get(k) for k in ("title", "comment", "likes"))
        if not all(isinstance(s, str) and s.strip() for s in (title, comment)):
            continue
        if type(likes) is not int or not 0 <= likes < 2**53:
            continue
        key = (title.strip()[:300], comment.strip()[:2000])
        if key in unique and likes <= unique[key]["likes"]:
            continue
        item = dict(title=key[0], comment=key[1], likes=likes)
        url = row.get("url")
        if isinstance(url, str) and url.startswith("https://") and urlsplit(url).hostname:
            item["url"] = url
        unique[key] = item
    if not unique:
        raise ValueError("no valid comments")
    return sorted(unique.values(), key=lambda item: -item["likes"])[:10]


def fetch(url, token):
    if not url.startswith("https://"):
        raise ValueError("HTTPS feed required")
    req = Request(url, headers={"Accept": "application/json"})
    if token:
        req.add_unredirected_header("Authorization", "Bearer " + token)
    with urlopen(req, timeout=15) as response:
        raw = response.read(5_000_001)
        if len(raw) > 5_000_000:
            raise ValueError("feed too large")
        return json.loads(raw)


def publish(source, rows, directory=OUTPUT):
    data = {"items": rank(rows), "updatedAt": datetime.now(timezone.utc).isoformat(), "sample": False}
    directory.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=directory, delete=False, encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    Path(f.name).replace(directory / f"{source}.json")


def main():
    failed = False
    for source in SOURCES:
        url = os.getenv(source.upper() + "_FEED_URL")
        if not url:
            print(source, "skipped (feed not configured)")
            continue
        try:
            publish(source, fetch(url, os.getenv(source.upper() + "_FEED_TOKEN")))
            print(source, "updated")
        except (ValueError, OSError, EOFError) as error:
            print(source, type(error).__name__, file=sys.stderr)
            failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
