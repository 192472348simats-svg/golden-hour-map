import { test, expect } from "@playwright/test";
test.use({
  channel: "msedge",
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
});
for (const width of [1366, 390])
  test("Scenario controls " + width, async ({ page }) => {
    test.setTimeout(65000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await page.goto("http://127.0.0.1:5173");
    await expect(page.locator("aside")).toBeVisible();
    const box = await page.locator(".mapArea").boundingBox();
    const outline = await page
      .locator("svg.overlay g[transform]>path")
      .first()
      .boundingBox();
    expect(outline!.x).toBeGreaterThanOrEqual(box!.x);
    expect(outline!.y).toBeGreaterThanOrEqual(box!.y);
    expect(outline!.x + outline!.width).toBeLessThanOrEqual(
      box!.x + box!.width,
    );
    const close = () =>
      page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByLabel("About the map").click();
    await close();
    await page.getByLabel("Map layers").click();
    await page.getByLabel("Assumed bases").check();
    await page.getByLabel("Map layers").click();
    await expect(page.locator(".pin.base")).toHaveCount(7);
    await page.getByLabel("Bonai Hospital", { exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Neurosurgeon");
    await close();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await page.locator(".rows button").nth(2).click();
    await expect(page.getByRole("dialog")).toContainText("Ambulance to crash");
    await close();
    await page.locator(".assume").click();
    await expect(page.getByRole("slider")).toHaveCount(9);
    await page.getByLabel("Time limit").fill("70");
    await close();
    await expect(page.locator(".caption")).toContainText("70 min");
    await page.locator(".assume").click();
    await page.getByText("Reset", { exact: true }).click();
    await close();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await page.locator("nav button").nth(1).click();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByRole("switch").click();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await page.locator("nav button").last().click();
    await page.getByLabel("Hospital options").selectOption("1");
    await expect(page.getByText("After", { exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByText("Before", { exact: true }).click();
    await page.getByLabel("Ambulance options").selectOption("2");
    await expect(page.locator(".pin.chosen")).toHaveCount(1);
    expect(errors).toEqual([]);
  });
test("Missing sample shows an error and retries", async ({ page }) => {
  await page.route(
    "**/sample.json",
    (r) => r.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await page.goto("http://127.0.0.1:5173");
  await page.getByText("Try again").click();
  await expect(page.locator("aside")).toBeVisible();
});
test("Inspect a road on the map and zoom", async ({ page }) => {
  await page.goto("http://127.0.0.1:5173");
  await page.waitForSelector(".hit");
  const path = await page.locator(".hit").evaluateAll((paths) => {
    for (const p of paths) {
      const path = p as SVGPathElement;
      const pt = path
        .getPointAtLength(path.getTotalLength() / 2)
        .matrixTransform(path.getScreenCTM()!);
      if (document.elementFromPoint(pt.x, pt.y) === path) return [pt.x, pt.y];
    }
  });
  if (!path) throw Error("No clickable road");
  await page.mouse.click(path[0], path[1]);
  await expect(page.locator("dialog")).toContainText("Drive to hospital");
  await page.keyboard.press("Escape");
  await page.getByLabel("Zoom in").click();
  await page.getByLabel("Fit district").click();
});
