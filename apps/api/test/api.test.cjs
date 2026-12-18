const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { buffer } = require("node:stream/consumers");
const { ZipFile } = require("yazl");
const { NestFactory } = require("@nestjs/core");
const { AppModule } = require("../dist/app");
const { mkdtemp, mkdir, writeFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

let app, url;
before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
});
after(() => app.close());

test("history isolates dates and rejects invalid queries", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "glow-test-"));
  const previous = process.env.GLOW_DATA_DIR;
  process.env.GLOW_DATA_DIR = root;
  t.after(async () => {
    if (previous === undefined) delete process.env.GLOW_DATA_DIR;
    else process.env.GLOW_DATA_DIR = previous;
    await rm(root, { recursive: true, force: true });
  });
  const dir = join(root, "history", "2020-01-02");
  await mkdir(dir, { recursive: true });
  const item = {
    title: "测试",
    heat: "10 热度",
    url: "https://example.com/post",
  };
  await writeFile(
    join(dir, "weibo.json"),
    JSON.stringify({
      provider: "NewsNow",
      updatedAt: "2020-01-01T16:00:00+00:00",
      items: [item],
    }),
  );
  const get = (day) => fetch(url + "/api/home?date=" + day);
  const data = await (await get("2020-01-02")).json();
  assert.deepEqual(data.dates, ["2020-01-02"]);
  assert.deepEqual(data.boards.weibo.items, [item]);
  assert.deepEqual(data.boards.zhihu.items, []);
  assert.deepEqual(
    (await (await get("2020-01-01")).json()).boards.weibo.items,
    [],
  );
  for (const invalid of [
    "2020-02-30",
    "9999-01-01",
    "..",
    "2020-01-02&date=foo",
  ])
    assert.equal((await get(invalid)).status, 400);
});

async function upload(data, format) {
  const body = new FormData();
  body.append("file", new Blob([data]), "test.docx");
  body.append("format", format);
  return fetch(url + "/api/tools/word", { method: "POST", body });
}
test("Word upload extracts headings and text", async () => {
  const zip = new ZipFile();
  zip.addBuffer(
    Buffer.from(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>标题</w:t></w:r></w:p><w:p><w:r><w:t>甲 &amp; 乙</w:t></w:r></w:p></w:body></w:document>',
    ),
    "word/document.xml",
  );
  zip.end();
  const data = await buffer(zip.outputStream);
  const md = await upload(data, "md");
  assert.equal(md.status, 201);
  assert.deepEqual(await md.json(), { text: "## 标题\n\n甲 & 乙" });
  assert.deepEqual(await (await upload(data, "txt")).json(), {
    text: "标题\n甲 & 乙",
  });
});
test("reject malformed files and excessive sizes", async () => {
  assert.equal((await upload("bad", "md")).status, 400);
  assert.equal((await upload(Buffer.alloc(5242881), "txt")).status, 413);
});
test("local chat uses homepage snapshot and validates inputs", async () => {
  const { boards } = await (await fetch(url + "/api/home")).json();
  assert.equal(Object.keys(boards).length, 4);
  const chat = (messages) =>
    fetch(url + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, mode: "local" }),
    });
  assert.equal((await chat([])).status, 400);
  const { content } = await (
    await chat([{ role: "user", content: "微博热搜" }])
  ).json();
  assert.ok(content.includes(boards.weibo.items[0]?.title ?? "暂无数据"));
});
