"""Publish the first ten topics in each upstream ranking."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = Path(os.getenv("GLOW_DATA_DIR") or ROOT / "data")
SOURCES = {
    "toutiao": "https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc",
    "jin10": "https://cdn.jin10.com/json/index/hits_rank.json",
    "weibo": "https://newsnow.busiyi.world/api/s?id=weibo",
    "zhihu": "https://newsnow.busiyi.world/api/s?id=zhihu",
}
BEIJING = timezone(timedelta(hours=8))


def rank(rows):
    if not isinstance(rows, list):
        raise ValueError("expected a JSON array")
    unique = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        title = row.get("title")
        if not isinstance(title, str) or not title.strip():
            continue
        key = title.strip()[:300]
        if key in unique:
            continue
        item = dict(title=key)
        if isinstance(row.get("heat"), str) and row["heat"].strip():
            item["heat"] = row["heat"].strip()[:60]
        url = row.get("url")
        if isinstance(url, str) and url.startswith("https://") and urlsplit(url).hostname:
            item["url"] = url
        unique[key] = item
        if len(unique) == 10:
            break
    if not unique:
        raise ValueError("no valid topics")
    return list(unique.values())


def unpack(source, payload):
    if source == "toutiao":
        rows = []
        for row in payload["data"]:
            value = str(row.get("HotValue", ""))
            rows.append(dict(title=row["Title"], url=row["Url"],
                             heat=f"{int(value):,} 热度" if value.isdecimal() else None))
        return rows, None
    if source == "jin10":
        daily = payload["all"]["daily"]
        stamp = datetime.fromisoformat(daily["updated_at"]).replace(tzinfo=BEIJING)
        return [dict(title=row["title"], url=f"https://xnews.jin10.com/details/{row['id']}")
                for row in daily["news"]], stamp
    if payload["id"] != source:
        raise ValueError("unexpected board")
    stamp = datetime.fromtimestamp(payload["updatedTime"] / 1000, BEIJING)
    return [dict(title=row["title"], url=row["url"], heat=(row.get("extra") or {}).get("info"))
            for row in payload["items"]], stamp


def fetch(url, token):
    if not url.startswith("https://"):
        raise ValueError("HTTPS feed required")
    req = Request(url, headers={
        "Accept": "application/json,text/html",
        "User-Agent": "Mozilla/5.0 (compatible; Glowworm/1.0; +https://github.com/hareBunny/Glowworm)",
    })
    if token:
        req.add_unredirected_header("Authorization", "Bearer " + token)
    with urlopen(req, timeout=15) as response:
        raw = response.read(5_000_001)
        if len(raw) > 5_000_000:
            raise ValueError("feed too large")
        return json.loads(raw)


def write_snapshot(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False, encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    Path(f.name).replace(path)


def publish(source, rows, directory=OUTPUT, *, now=None, provider="custom"):
    stamp = (now or datetime.now(timezone.utc)).astimezone(BEIJING)
    data = {"items": rank(rows), "updatedAt": stamp.isoformat(), "provider": provider}
    write_snapshot(directory / "history" / stamp.date().isoformat() / f"{source}.json", data)
    write_snapshot(directory / f"{source}.json", data)


def collect(source):
    try:
        url = os.getenv(source.upper() + "_FEED_URL")
        if url:
            publish(source, fetch(url, os.getenv(source.upper() + "_FEED_TOKEN")))
        else:
            rows, stamp = unpack(source, fetch(SOURCES[source], None))
            provider = "NewsNow" if source in ("weibo", "zhihu") else source
            publish(source, rows, now=stamp, provider=provider)
        print(source, "updated")
        return True
    except (ValueError, OSError, EOFError, KeyError, TypeError, AttributeError, OverflowError) as error:
        print(source, type(error).__name__, file=sys.stderr)
        return False


def main():
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(collect, SOURCES))
    return int(not all(results))


if __name__ == "__main__":
    sys.exit(main())
