import { expect, test } from "@playwright/test";
import fs from "node:fs";

test.describe("SunSeat playback and core flows", () => {
  test("plays, pauses, scrub-pauses, and restarts from the end", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "SunSeat" })).toBeVisible();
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
    await expect(page.locator(".note")).toContainText("front of the bus");

    await page.getByRole("tab", { name: "Flight" }).click();
    await expect(page.locator(".note")).toContainText("Window A");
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
});
