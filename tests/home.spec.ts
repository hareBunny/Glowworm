import { test, expect } from "@playwright/test";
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
    await page.getByLabel("聊天输入").fill("微博热评");
    await page.getByLabel("聊天输入").press("Enter");
    await expect(page.locator(".assistant")).toContainText("微博");
    await page.getByTitle("新对话").click();
    await page.locator("article .row").first().click();
    await page.getByText("聊聊这个话题").click();
    await expect(page.getByLabel("聊天输入")).toHaveValue(/今日头条/);
    await page.getByText("字数统计").click();
    await page.getByLabel("文本内容").fill("今天 好");
    await expect(page.getByRole("dialog")).toContainText("3 非空字符");
    await page.keyboard.press("Escape");
    await page.getByLabel("聊天记录").click();
    await expect(page.getByRole("dialog")).toContainText("微博热评");
  });
}
