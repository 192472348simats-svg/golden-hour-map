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
    await page.goto("http://127.0.0.1:8000");
    await expect(page.locator("aside")).toBeVisible();
    const api = async (path: string, data = {}) =>
      (
        await page.request.post("http://127.0.0.1:8000/api/" + path, { data })
      ).json();
    const exact = async (data: Record<string, unknown>) => {
      const response = await api("coverage", data);
      await expect(page.locator(".metric")).toHaveText(
        response.km_by_class.beyond.toFixed(1) + "carriageway km",
      );
      await expect(page.locator(".hit")).toHaveCount(response.features.length);
      await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
    };
    await exact({ mode: "any" });
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.locator(".estimate")).toContainText(
      "Model estimate, assumed speeds",
    );
    await expect(page.locator(".faster b")).toHaveText("129.0 km", {
      timeout: 30000,
    });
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
    await page.getByText("18 map pins to check").click();
    await expect(page.locator("dialog .siteRow")).toHaveCount(18);
    await page.locator("dialog .siteRow").first().click();
    await expect(page.locator("dialog")).toContainText("Verify location");
    await close();
    await page.getByLabel("About the map").click();
    await close();
    await page.getByLabel("Map layers").click();
    await page.getByLabel("Assumed bases").check();
    await page.getByLabel("Map layers").click();
    await expect(page.locator(".pin.base").first()).toBeAttached();
    await page.getByLabel("Map layers").click();
    await page.getByLabel("Assumed bases").uncheck();
    await page.getByLabel("Map layers").click();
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
    await exact({ mode: "any", settings: { limit: 70 } });
    await expect(page.locator(".caption")).toContainText("70 min");
    await page.locator(".assume").click();
    await page.getByText("Reset", { exact: true }).click();
    await close();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await page.locator("nav button").nth(1).click();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await exact({ mode: "capable" });
    await page.getByRole("switch").click();
    await exact({ mode: "capable", include_unverified: true });
    await expect(page.getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByRole("switch").click();
    if (width === 390) await page.getByLabel("Toggle coverage details").click();
    await page.locator("nav button").last().click();
    await expect(page.locator(".faster b")).toHaveText("564.1 km");
    if (width === 390) {
      await expect(page.locator(".roadKey")).toBeInViewport();
      const headline = await page.locator(".metric").boundingBox();
      const cards = await page.locator(".compare").boundingBox();
      expect(headline!.y + headline!.height).toBeLessThan(cards!.y);
    }
    const ranking = await api("recommend");
    for (const [i, options] of [
      ranking.ambulances,
      ranking.upgrades,
    ].entries()) {
      await expect(page.locator(".cards strong").nth(i)).toHaveText(
        "+" + options[0].newly_within_km.toFixed(1) + " carriageway km",
      );
      await expect(
        page.locator(".cards select").nth(i).locator("option"),
      ).toHaveCount(5);
    }
    await page.getByLabel("Hospital options").selectOption("1");
    await expect(page.getByText("After", { exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await exact({ upgraded_hospitals: [ranking.upgrades[1].id] });
    const faster = await api("coverage", {
      upgraded_hospitals: [ranking.upgrades[1].id],
      settings: {
        trunk: 65,
        primary: 55,
        secondary: 45,
        tertiary: 40,
        other: 30,
      },
    });
    await expect(page.locator(".faster b")).toHaveText(
      faster.km_by_class.beyond.toFixed(1) + " km",
    );
    await page.getByText("Before", { exact: true }).click();
    await page.getByLabel("Ambulance options").selectOption("2");
    await exact({ added_bases: [ranking.ambulances[2].id] });
    await expect(page.locator(".pin.chosen")).toHaveCount(1);
    if (width === 390) {
      for (const viewport of [
        { width: 320, height: 568 },
        { width: 568, height: 320 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(viewport);
        await expect(page.locator(".roadKey")).toBeInViewport();
        await expect(page.locator(".metric")).toBeInViewport();
        await expect(page.locator(".compare")).toBeInViewport();
        const map = await page.locator(".mapArea").boundingBox();
        expect(map!.height).toBeGreaterThan(150);
        expect(
          await page
            .locator(".roadKey .dash")
            .evaluate((el) => getComputedStyle(el).maskImage),
        ).toContain("gradient");
      }
    }
    expect(errors).toEqual([]);
  });
test("Unavailable API shows an error and retries", async ({ page }) => {
  await page.route(
    "**/api/meta",
    (r) => r.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await page.goto("http://127.0.0.1:8000");
  await page.getByText("Try again").click();
  await expect(page.locator("aside")).toBeVisible();
});
test("Inspect a road on the map and zoom", async ({ page }) => {
  await page.goto("http://127.0.0.1:8000");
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
  await expect(page.locator("dialog")).toContainText("Drive to destination");
  await expect(page.locator("dialog .siteRow")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.getByLabel("Zoom in").click();
  await page.getByLabel("Fit district").click();
});

test("Best case, new speeds and failed coverage recovery", async ({
  page,
  request,
}) => {
  test.setTimeout(60000);
  const root = "http://127.0.0.1:8000";
  await page.goto(root);
  await page.locator("nav button").last().click();
  await expect(page.locator(".cards strong")).toHaveCount(2);
  await page.getByRole("switch").click();
  await expect(page.getByText("No eligible upgrades remain.")).toBeVisible();
  await page.locator(".assume").click();
  await page.getByLabel("Trunk", { exact: false }).fill("38");
  await page.getByLabel("Night / rain speed cut").fill("20");
  await page.keyboard.press("Escape");
  const res = await request.post(root + "/api/coverage", {
    data: {
      mode: "capable",
      include_unverified: true,
      settings: { trunk: 38, cut: 20 },
    },
  });
  const expected = (await res.json()).km_by_class.beyond.toFixed(1);
  await expect(page.locator(".metric")).toHaveText(
    expected + "carriageway km",
    {
      timeout: 30000,
    },
  );
  await page.route(
    "**/api/coverage",
    (r) => r.fulfill({ status: 503, body: "Offline" }),
    { times: 1 },
  );
  await page.getByRole("switch").click();
  await page.getByText("Retry", { exact: true }).click();
  await expect(page.locator(".sync")).toHaveCount(0);
  await expect(page.locator(".cards strong")).toHaveCount(2);
});
