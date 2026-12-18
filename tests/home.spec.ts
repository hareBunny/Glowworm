import { test, expect } from "@playwright/test";
test("archived topic opens original in a new tab", async ({
  page,
  context,
}) => {
  await page.route("**/api/home*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.dates = ["2020-01-02"];
    if (route.request().url().includes("date=2020-01-02"))
      json.boards.weibo = {
        provider: "custom",
        updatedAt: "2020-01-02T03:00:00Z",
        items: [
          {
            title: "归档话题",
            url: "https://example.com/post",
          },
        ],
      };
    await route.fulfill({ json });
  });
  await context.route("https://example.com/post", (route) =>
    route.fulfill({ body: "post" }),
  );
  await page.goto("/");
  await page.getByText("历史查询").click();
  await page.getByLabel("已归档日期").selectOption("2020-01-02");
  const opened = page.waitForEvent("popup");
  await page.getByText("归档话题").click();
  const popup = await opened;
  await expect(popup).toHaveURL("https://example.com/post");
  await popup.close();
  await expect(page.getByLabel("热榜日期")).toHaveValue("2020-01-02");
});
for (const width of [1440, 390]) {
  test("homepage " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator("article .row")).toHaveCount(40);
    await expect(page.locator("img")).not.toHaveCount(0);
    await page.evaluate(() =>
      Promise.all(Array.from(document.images, (i) => i.decode())),
    );
    await page.screenshot({ path: info.outputPath("home.png") });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByLabel("聊天输入").fill("微博热搜");
    await page.getByLabel("聊天输入").press("Enter");
    await expect(page.locator(".assistant")).toContainText("微博");
    await page.getByTitle("新对话").click();
    await expect(page.locator("article .row a").first()).toHaveAttribute(
      "href",
      /^https:\/\/www\.toutiao\.com\//,
    );
    await page.locator("article .more").first().click();
    await page.getByText("聊聊这个话题").click();
    await expect(page.getByLabel("聊天输入")).toHaveValue(/今日头条/);
    await page.getByText("字数统计").click();
    await page.getByLabel("文本内容").fill("今天 好");
    await expect(page.getByRole("dialog")).toContainText("3 非空字符");
    await page.keyboard.press("Escape");
    await page.getByLabel("聊天记录").click();
    await expect(page.getByRole("dialog")).toContainText("微博热搜");
    await page.keyboard.press("Escape");
    await page.getByText("历史查询").click();
    await page.getByLabel("热榜日期").fill("2001-01-01");
    await expect(page.getByRole("status")).toContainText("暂无热榜记录");
    await page.getByText("返回今日").click();
    await expect(page.locator("article .row")).toHaveCount(40);
  });
}
