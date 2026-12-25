import { chromium } from "@playwright/test";
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  page.on("pageerror", (e) => console.log(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 160));
  });
  await page.goto("http://127.0.0.1:8000/");
  await page.waitForSelector("aside", { timeout: 15000 });
  await page.waitForTimeout(3300);
  console.log(
    await page.locator(".maplibregl-map").boundingBox(),
    await page.locator("g[transform]").first().getAttribute("transform"),
  );
  await page
    .locator(".faster b")
    .filter({ hasText: /km/ })
    .waitFor({ timeout: 30000 });
  await page.screenshot({ path: "desktop.png" });
  await page.locator("nav button").nth(1).click();
  await page.waitForTimeout(1700);
  await page
    .locator(".faster b")
    .filter({ hasText: /km/ })
    .waitFor({ timeout: 30000 });
  await page.screenshot({ path: "capable.png" });
  await page.locator("nav button").last().click();
  await page.waitForTimeout(2700);
  await page.screenshot({ path: "compare.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "mobile.png" });
} finally {
  await browser.close();
}
