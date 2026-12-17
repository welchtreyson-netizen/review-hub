import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test.beforeEach(async ({ page, request }) => {
  const response = await request.post("/api", { data: { action: "reset" } });
  expect(response.ok()).toBeTruthy();
  await page.goto("/");
});
test("local server guards writes and private paths", async ({ request }) => {
  expect(
    (
      await request.post("/api", {
        headers: { origin: "https://example.org" },
        data: { action: "reset" },
      })
    ).status(),
  ).toBe(403);
  expect((await request.get("/.data/local.sqlite")).status()).toBe(404);
  expect((await request.get("/.env")).status()).toBe(404);
  expect(
    (await request.post("/api", { data: { action: "invalid" } })).status(),
  ).toBe(400);
  expect(
    (await request.post("/api", { data: { action: "state" } })).ok(),
  ).toBeTruthy();
});
const phone = async (page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector("main");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
};
test("import, filter, feature and export untrusted text without executing markup", async ({
  page,
}) => {
  await page.getByText("Import", { exact: true }).click();
  const input = page.getByLabel("JSON reviews");
  const [sample] = JSON.parse(await input.inputValue());
  await input.fill(
    JSON.stringify([{ ...sample, text: "<script>window.bad=true</script>" }]),
  );
  await page.getByRole("button", { name: "Import reviews" }).click();
  await page.getByLabel("Source", { exact: true }).selectOption("Community");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByLabel("Feature Ivy Dale").click();
  await page.getByText("Showcase", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Export HTML").click();
  const html = await readFile(await (await download).path(), "utf8");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
});
test("phone outage and reconnect", async ({ page }) => {
  await phone(page);
  await page.getByText("Sources", { exact: true }).click();
  await page.getByText("Simulate outage").first().click();
  await page.getByText("Sync reviews").click();
  await expect(page.getByRole("status")).toContainText("Offline");
  await page.getByText("Reconnect").click();
  await page.getByText("Sync reviews").click();
  await page.getByText("Reviews", { exact: true }).click();
  await expect(page.locator("#results")).toHaveText("36 reviews");
});
test("local digest uses the filtered review set", async ({ page }) => {
  test.skip(!process.env.TEST_LOCAL_AI, "Requires a local model");
  await page.getByLabel("Search reviews").fill("lamp");
  await page.getByText("Digest", { exact: true }).click();
  await page.getByText("Generate summary").click();
  await expect(page.locator("#answer")).toHaveText(/.{24,}/, {
    timeout: 20000,
  });
  await expect(page.locator("#answer")).not.toContainText("unavailable");
});
