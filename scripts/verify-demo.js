import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
});
const base = "https://demo.invalid/demos/site/";
const root = resolve("dist");
const errors = [];
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(6000);
page.on("pageerror", (e) => {
  console.log(e.message);
  errors.push(e.message);
});
await page.route("**/*", async (route) => {
  const request = route.request();
  const url = request.url();
  if (url.startsWith("blob:")) return route.continue();
  if (!url.startsWith(base) || request.method() !== "GET") {
    errors.push(url);
    return route.abort();
  }
  const path = resolve(root, url.slice(base.length) || "index.html");
  if (!path.startsWith(root + sep)) return route.abort();
  try {
    await route.fulfill({ path });
  } catch {
    errors.push(url);
    await route.abort();
  }
});
try {
  await page.goto(base);
  await expect(page.locator(".demo-notice")).toBeVisible();
  await expect(page.locator("main")).toBeVisible();
  await page.getByText("Sync reviews").click();
  await expect(page.locator("#results")).toHaveText("36 reviews");
  await page.getByText("Digest", { exact: true }).click();
  await expect(page.locator("dialog")).toContainText("36 matching reviews");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator("main")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await expect(page.locator("#results")).toHaveText("33 reviews");
  expect(errors).toEqual([]);
  console.log(
    "Browser-only build passed. No remote requests, missing assets or unexpected persistence.",
  );
} finally {
  if (errors.length) console.log(errors.slice(0, 10));
  await browser.close();
}
