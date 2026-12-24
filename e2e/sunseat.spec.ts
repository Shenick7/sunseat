import { expect, test } from "@playwright/test";
import fs from "node:fs";

test.describe("SunSeat playback and core flows", () => {
  test("plays, pauses, scrub-pauses, and restarts from the end", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "SunSeat", exact: true })).toBeVisible();
    await page.locator('input[type="date"]').fill("2026-12-24");
    await page.locator('input[type="time"]').fill("08:00");

    const play = page.getByRole("button", { name: /Play journey playback|Pause journey playback/ });
    const scrub = page.locator("#journey-scrub");
    await play.click();
    await expect(page.getByRole("button", { name: "Pause journey playback" })).toBeVisible();
    await page.waitForTimeout(800);
    const advanced = Number(await scrub.inputValue());
    expect(advanced).toBeGreaterThan(0);
    await expect(page.locator(".cabin-head h2")).not.toContainText("8:00 AM");

    await play.click();
    await expect(page.getByRole("button", { name: "Play journey playback" })).toBeVisible();
    const paused = await scrub.inputValue();
    await page.waitForTimeout(400);
    expect(await scrub.inputValue()).toBe(paused);

    await play.click();
    await page.waitForTimeout(300);
    await scrub.fill("40");
    await expect(page.getByRole("button", { name: "Play journey playback" })).toBeVisible();
    expect(await scrub.inputValue()).toBe("40");

    const max = await scrub.getAttribute("max");
    await scrub.fill(max ?? "0");
    await play.click();
    await expect(page.getByRole("button", { name: "Pause journey playback" })).toBeVisible();
    await page.waitForTimeout(700);
    expect(Number(await scrub.inputValue())).toBeLessThan(Number(max));
    expect(Number(await scrub.inputValue())).toBeGreaterThan(0);
  });

  test("still plays when the browser prefers reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await page.goto("/");
    await page.locator('input[type="date"]').fill("2026-12-24");
    await page.locator('input[type="time"]').fill("08:00");
    await page.getByRole("button", { name: "Play journey playback" }).click();
    await page.waitForTimeout(700);
    expect(Number(await page.locator("#journey-scrub").inputValue())).toBeGreaterThan(0);
    await context.close();
  });

  test("switches modes, swaps, applies presets, and downloads a PNG", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Bus" }).click();
    await expect(page.locator(".form-panel .note")).toContainText("front of the bus");

    await page.getByRole("tab", { name: "Flight" }).click();
    await expect(page.locator(".form-panel .note")).toContainText("Window A");
    await expect(page.locator(".cabin-stage svg")).toContainText("A");
    await expect(page.locator(".cabin-stage svg")).toContainText("F");

    await page.getByRole("tab", { name: "Train" }).click();
    const presets = page.locator(".presets button");
    await expect(presets).toHaveCount(8);
    for (let i = 0; i < 8; i += 1) {
      await presets.nth(i).click();
      await expect(page.locator(".verdict h2")).toBeVisible();
    }

    await presets.nth(0).click();
    const from = page.locator(".place-field input").nth(0);
    const to = page.locator(".place-field input").nth(1);
    const beforeFrom = await from.inputValue();
    const beforeTo = await to.inputValue();
    await page.getByRole("button", { name: "Swap origin and destination" }).click();
    await expect(from).toHaveValue(beforeTo);
    await expect(to).toHaveValue(beforeFrom);
    await expect(page.locator(".readout dd").first()).not.toContainText("NaN");

    await presets.nth(7).click();
    await page.getByRole("tab", { name: "Train" }).click();
    await expect(page.locator(".empty h2")).toContainText("Choose two places");
    await expect(page.locator(".place-field input").nth(1)).toHaveValue("");

    await presets.nth(0).click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PNG" }).click();
    const download = await downloadPromise;
    const dest = "/tmp/sunseat-e2e-share.png";
    await download.saveAs(dest);
    expect(fs.statSync(dest).size).toBeGreaterThan(5000);
  });

  test("handles same-city routes and mobile layout", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const from = page.locator(".place-field input").nth(0);
    const to = page.locator(".place-field input").nth(1);
    await to.fill("Chennai");
    await page.locator(".suggest button").first().click();
    await from.fill("Chennai");
    await page.locator(".suggest button").first().click();
    await expect(page.locator(".empty h2")).toContainText("different places");
    await expect(page.locator("body")).not.toContainText("NaN");

    await page.locator(".presets button").nth(0).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    await page.getByRole("button", { name: "Play journey playback" }).click();
    await page.waitForTimeout(700);
    expect(Number(await page.locator("#journey-scrub").inputValue())).toBeGreaterThan(0);
  });

  test("shows honest shade wording, route confidence, seats, and planner tools", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.locator('input[type="date"]').fill("2026-12-24");
    await page.locator('input[type="time"]').fill("08:00");
    await expect(page.locator(".verdict-banner")).toBeVisible();
    await expect(page.locator(".verdict h2")).toContainText(/estimated shade from direct sunlight|Night journey|slightly cooler|Catch|brighter side|best sun views/i);
    await expect(page.locator(".confidence")).toContainText(/Curated corridor geometry|Great-circle|Estimated geodesic/);
    await expect(page.getByText("Daylight duration")).toBeVisible();
    await expect(page.getByText("Nighttime duration")).toBeVisible();
    await expect(page.getByText("Direct sunlight", { exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Seats" }).click();
    await expect(page.locator(".seat-panel")).toContainText(/either direction/i);
    await page.locator(".seat-controls select").nth(1).selectOption("3");
    await expect(page.locator(".seat.fam").first()).toBeVisible();
    const lastSeat = page.locator(".seat-row").first().locator(".seat").last();
    await expect(lastSeat).toBeVisible();
    const clipped = await lastSeat.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return rect.right > window.innerWidth - 8 || rect.width < 18;
    });
    expect(clipped).toBe(false);

    await page.getByRole("tab", { name: "Plan tools" }).click();
    await page.getByRole("button", { name: "+30m" }).click();
    await expect(page.locator('input[type="time"]').first()).toHaveValue("08:30");
    await expect(page.getByText("Compare times on this route")).toBeVisible();
    await expect(page.getByText("Calculate the way back on its own")).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test("searches station codes and train numbers", async ({ page }) => {
    await page.goto("/");
    const from = page.locator(".place-field input").nth(0);
    await from.fill("NDLS");
    await page.locator(".suggest button").first().click();
    await expect(from).toHaveValue(/NDLS|New Delhi/i);
    await page.getByPlaceholder("12621, Tamil Nadu Express, 52453").fill("12621");
    await page.getByRole("button", { name: /12621/ }).click();
    await expect(page.locator(".verdict h2")).toBeVisible();
  });
});

test.describe("Phase 4-6 weather, scenic, UX, and PWA", () => {
  test("falls back to astronomical mode when weather fails", async ({ page }) => {
    await page.route("https://api.open-meteo.com/**", (route) => route.abort());
    await page.goto("/");
    await page.locator('input[type="date"]').fill("2026-12-24");
    await page.locator('input[type="time"]').fill("08:00");
    await expect(page.getByText("Astronomical prediction")).toBeVisible();
    await expect(page.locator(".weather-panel")).toContainText(/astronomical mode|Weather is unavailable|Weather request failed/i);
    await expect(page.getByText("SunSeat Comfort Score").first()).toBeVisible();
  });

  test("shows scenic opportunities on Mumbai to Goa and keeps honest wording", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Mumbai → Goa/ }).click();
    await page.getByRole("tab", { name: "Scenic" }).click();
    await expect(page.locator(".scenic-panel")).toContainText(/Arabian Sea|Western Ghats/);
    await expect(page.locator(".scenic-panel")).toContainText(/Potential view/);
    await expect(page.locator(".scenic-panel")).toContainText(/Left|Right|either window/);
  });

  test("toggles theme and language without resetting journey inputs", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="date"]').fill("2026-12-26");
    await page.locator('input[type="time"]').fill("09:15");
    const from = page.locator(".place-field input").nth(0);
    const beforeFrom = await from.inputValue();
    await page.getByRole("button", { name: /Theme:/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", /light|dark/);
    await page.locator(".toolbar-field select").selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.locator('input[type="date"]')).toHaveValue("2026-12-26");
    await expect(page.locator('input[type="time"]')).toHaveValue("09:15");
    await expect(from).toHaveValue(beforeFrom);
    await page.locator(".toolbar-field select").selectOption("ta");
    await expect(page.locator("html")).toHaveAttribute("lang", "ta");
    await expect(page.locator('input[type="date"]')).toHaveValue("2026-12-26");
    await page.locator(".toolbar-field select").selectOption("en");
  });

  test("restores a shared trip from URL query params", async ({ page }) => {
    await page.goto(
      "/?mode=train&from=station-csmt&to=station-mao&date=2026-12-25&time=07:30&dur=420&pref=views&layout=3a",
    );
    await expect(page.locator(".place-field input").nth(0)).toHaveValue(/CSMT|Mumbai/i);
    await expect(page.locator(".place-field input").nth(1)).toHaveValue(/MAO|Madgaon|Margao/i);
    await expect(page.locator('input[type="date"]')).toHaveValue("2026-12-25");
    await expect(page.locator('input[type="time"]')).toHaveValue("07:30");
    await expect(page.locator('input[type="number"]')).toHaveValue("420");
    await expect(page.getByRole("button", { name: "Best Sun Views" })).toHaveClass(/on/);
    await page.getByRole("tab", { name: "Seats" }).click();
    await expect(page.locator(".seat-controls select").first()).toHaveValue("3a");
  });

  test("exposes a PWA manifest and registers a service worker", async ({ page }) => {
    await page.goto("/");
    const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(manifest).toBe("/manifest.webmanifest");
    const sw = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return "unsupported";
      const ready = await navigator.serviceWorker.ready;
      return ready.active?.scriptURL ?? "missing";
    });
    expect(sw).toMatch(/sw\.js/);
    const manifestJson = await page.request.get("/manifest.webmanifest");
    expect(manifestJson.ok()).toBeTruthy();
    const body = await manifestJson.json();
    expect(body.icons.some((icon: { sizes: string }) => icon.sizes === "192x192")).toBeTruthy();
    expect(body.icons.some((icon: { sizes: string }) => icon.sizes === "512x512")).toBeTruthy();
  });

  test("covers representative scenic corridors and compass fallback", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Flight" }).click();
    const from = page.locator(".place-field input").nth(0);
    const to = page.locator(".place-field input").nth(1);
    await from.fill("DEL");
    await page.locator(".suggest button").first().click();
    await to.fill("IXL");
    await page.locator(".suggest button").first().click();
    await page.getByRole("tab", { name: "Scenic" }).click();
    await expect(page.locator(".scenic-panel")).toContainText(/Himalayan|Potential view|No validated scenic/);
    await page.getByRole("tab", { name: "Compass" }).click();
    await expect(page.getByRole("heading", { name: "Live Sun Compass" })).toBeVisible();
    await page.getByRole("button", { name: "Use my location and compass" }).click();
    await expect(page.locator(".compass-panel")).toContainText(/permission|heading|Location|compass/i);
  });
});
