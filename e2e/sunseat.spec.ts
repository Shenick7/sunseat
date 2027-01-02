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
    await scrub.evaluate((node) => {
      const input = node as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, "40");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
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
      if (msg.type() === "error" && !/429|open-meteo|india-intel-worker|metar/i.test(msg.text())) errors.push(msg.text());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.locator('input[type="date"]').fill("2026-12-24");
    await page.locator('input[type="time"]').fill("08:00");
    await expect(page.locator(".verdict-banner")).toBeVisible();
    await expect(page.locator(".verdict h2")).toContainText(/estimated shade from direct sunlight|Night journey|slightly cooler|Catch|brighter side|best sun views/i);
    await expect(page.locator(".confidence")).toContainText(/Curated simplified corridor|Great-circle|Estimated geodesic/);
    await expect(page.getByText("Daylight duration")).toBeVisible();
    await expect(page.getByText("Nighttime duration")).toBeVisible();
    await expect(page.getByText("Direct sunlight", { exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Seats" }).click();
    await expect(page.locator(".seat-panel")).toContainText(/either direction/i);
    await page.locator(".seat-controls select").nth(1).selectOption("3");
    await expect(page.locator(".seat.fam").first()).toBeVisible();
    const lastSeat = page.locator(".seat").last();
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
    await page.getByPlaceholder("12621, Lalbagh, Tamil Nadu Express").fill("12621");
    await page.getByRole("button", { name: /12621/ }).click();
    await expect(page.locator(".verdict h2")).toBeVisible();
  });
});

test.describe("authentic seat maps, train search, recents, and form alignment", () => {
  test("renders IRCTC 2S, sleeper bays, bus aisle, and flight aisle maps", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Seats" }).click();
    await page.locator(".seat-controls select").first().selectOption("2s");
    await expect(page.locator(".seat-panel")).toContainText("1");
    await expect(page.locator(".seat-panel")).toContainText("WS");
    await expect(page.locator("[data-aisle='true']").first()).toBeVisible();
    await expect(page.locator(".coach-map")).not.toContainText(/\b1A\b/);
    await expect(page.locator(".coach-map")).not.toContainText(/\b1F\b/);

    await page.locator(".seat-controls select").first().selectOption("sl");
    await expect(page.locator(".sleeper-bay").first()).toContainText("Bay 1");
    await expect(page.locator(".sleeper-bay").first()).toContainText("LB");
    await expect(page.locator(".sleeper-bay").first()).toContainText("SL");
    await expect(page.locator("[data-aisle='true']").first()).toBeVisible();

    await page.locator(".seat-controls select").first().selectOption("2a");
    await expect(page.locator(".sleeper-bay").first()).toContainText("1");
    await expect(page.locator(".coach-map")).not.toContainText("MB");

    await page.locator(".seat-controls select").first().selectOption("1a");
    await expect(page.locator(".seat-panel")).toContainText("Coupe A");
    await expect(page.locator(".seat-panel")).toContainText("Cabin B");

    await page.getByRole("tab", { name: "Bus" }).click();
    await page.getByRole("tab", { name: "Seats" }).click();
    await expect(page.locator("[data-aisle='true']").first()).toBeVisible();
    await expect(page.locator(".seat-panel")).toContainText("W");

    await page.getByRole("tab", { name: "Flight" }).click();
    const from = page.locator(".place-field input").nth(0);
    const to = page.locator(".place-field input").nth(1);
    await from.fill("MAA");
    await page.locator(".suggest button").first().click();
    await to.fill("DEL");
    await page.locator(".suggest button").first().click();
    await page.getByRole("tab", { name: "Seats" }).click();
    await expect(page.locator("[data-aisle='true']").first()).toBeVisible();
    await expect(page.locator(".seat-panel")).toContainText("1A");
    await expect(page.locator(".seat-panel")).toContainText("1F");
  });

  test("real database auto-fills 12621 official time and explains unknown train numbers", async ({ page }) => {
    await page.goto("/");
    const search = page.getByPlaceholder("12621, Lalbagh, Tamil Nadu Express");
    await search.fill("12621");
    await expect(page.getByRole("button", { name: /12621/ })).toBeVisible();
    await page.getByRole("button", { name: /12621/ }).click();
    await expect(page.locator(".place-field input").nth(0)).toHaveValue(/MAS|Chennai/i);
    await expect(page.locator(".place-field input").nth(1)).toHaveValue(/NDLS|New Delhi/i);
    await expect(page.locator(".verdict h2")).toBeVisible();
    await expect(page.locator("input[type='time']")).toHaveValue("22:00");
    await expect(page.locator(".train-selected")).toContainText(/Trains at a Glance 2026/);

    // Boarding/alighting picker: shade segment Vijayawada -> Nagpur only.
    const dateBefore = await page.locator("input[type='date']").inputValue();
    await page.getByLabel("Boarding station").selectOption("1");
    await page.getByLabel("Alighting station").selectOption("5");
    await expect(page.locator(".place-field input").nth(0)).toHaveValue(/BZA|Vijayawada/i);
    await expect(page.locator(".place-field input").nth(1)).toHaveValue(/NGP|Nagpur/i);
    await expect(page.locator("input[type='time']")).toHaveValue("03:50");
    await expect(page.locator("input[type='number']")).toHaveValue("595");
    await expect(page.locator(".train-segment")).toContainText(/boarding-to-alighting segment only/i);
    const dateAfter = await page.locator("input[type='date']").inputValue();
    expect(new Date(`${dateAfter}T00:00:00Z`).getTime() - new Date(`${dateBefore}T00:00:00Z`).getTime()).toBe(86400000);

    await search.fill("99999");
    await expect(page.locator(".train-miss")).toContainText(/99999/);
    await expect(page.locator(".train-miss")).toContainText(/real train database/i);
  });

  test("finds Khammam by station code and keeps 3E side-middle berths", async ({ page }) => {
    await page.goto("/");
    const from = page.locator(".place-field input").nth(0);
    await from.click();
    await from.fill("KMT");
    await expect(page.locator(".suggest button").first()).toContainText(/KMT|Khammam/i);
    await page.locator(".suggest button").first().click();
    await expect(from).toHaveValue(/KMT|Khammam/i);

    await page.getByRole("tab", { name: "Seats" }).click();
    await page.locator(".seat-controls select").first().selectOption("3e");
    await expect(page.locator(".sleeper-bay").first()).toContainText("SM");
    await expect(page.locator(".sleeper-bay").first()).toContainText("SU");
    await expect(page.locator(".sleeper-bay").first().locator("[data-seat='9 SU']")).toBeVisible();
  });

  test("deduplicates recent searches for the same Chennai to Bengaluru route", async ({ page }) => {
    await page.goto("/");
    await page.locator(".presets button").filter({ hasText: "Mumbai → Goa" }).click();
    await page.locator(".presets button").filter({ hasText: "Chennai → Bengaluru" }).click();
    await expect(page.locator(".saved-routes")).toContainText("Recent searches");
    const chips = page.locator(".saved-routes .chip-row").last().locator("button");
    await expect(chips.filter({ hasText: "Chennai → Bengaluru" })).toHaveCount(1);

    const from = page.locator(".place-field input").nth(0);
    const to = page.locator(".place-field input").nth(1);
    await from.fill("Chennai");
    await page.locator(".suggest button").first().click();
    await to.fill("Bengaluru");
    await page.locator(".suggest button").first().click();
    await expect(page.locator(".saved-routes .chip-row").last().locator("button").filter({ hasText: "Chennai → Bengaluru" })).toHaveCount(1);
  });

  test("keeps Date, Departure, and Duration aligned on phone and tablet", async ({ page }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 820, height: 1180 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      const date = page.locator('.when-row input[type="date"]');
      const time = page.locator('.when-row input[type="time"]');
      const duration = page.locator('.when-row input[type="number"]');
      const boxes = await Promise.all([date.boundingBox(), time.boundingBox(), duration.boundingBox()]);
      for (const box of boxes) {
        expect(box).toBeTruthy();
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      expect(Math.abs(boxes[0]!.height - boxes[1]!.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(boxes[1]!.height - boxes[2]!.height)).toBeLessThanOrEqual(1);
      if (viewport.width >= 768) {
        expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThanOrEqual(2);
        expect(Math.abs(boxes[1]!.y - boxes[2]!.y)).toBeLessThanOrEqual(2);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
    }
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

  test("shows a current METAR hint for covered Indian airports and hides it when the feed fails", async ({ page }) => {
    await page.route("https://india-intel-worker.darshancalendar.workers.dev/v1/public/metar", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          source: { id: "noaa-metar", name: "NOAA AviationWeather.gov METAR" },
          status: "ok",
          data: [
            {
              icao: "VIDP",
              iata: "DEL",
              city: "Delhi",
              visibKm: 8,
              wxCode: "OVC",
              wxLabel: "Overcast",
              observedAtUTC: "2027-01-01T19:30:00.000Z",
              rawOb: "METAR VIDP 011930Z 25004KT 8000 OVC020 10/06 Q1019 NOSIG",
            },
            {
              icao: "VABB",
              iata: "BOM",
              city: "Mumbai",
              visibKm: 10,
              wxCode: "CLR",
              wxLabel: "Clear / Fair",
              observedAtUTC: "2027-01-01T19:30:00.000Z",
              rawOb: "METAR VABB 011930Z 08003KT 9999 NSC 27/18 Q1014 NOSIG",
            },
          ],
        }),
      });
    });
    await page.goto("/");
    await expect(page.locator(".metar-hint")).toHaveCount(0);
    await page.getByRole("button", { name: /Delhi → Mumbai/ }).click();
    await expect(page.locator(".metar-hint")).toBeVisible();
    await expect(page.locator(".metar-hint")).toContainText("Current conditions at departure/arrival airport");
    await expect(page.locator(".metar-hint")).toContainText("not a forecast for your flight time");
    await expect(page.locator(".metar-hint")).toContainText("Overcast at departure now, views may be limited");
    await expect(page.locator(".metar-hint")).toContainText("Clear skies at arrival now");
    await expect(page.locator(".metar-hint")).toContainText("Current observation");
    await expect(page.locator(".metar-hint")).toContainText("IST");
    await expect(page.locator(".metar-hint")).toContainText("NOAA AviationWeather METAR");
    await expect(page.locator(".metar-hint")).toContainText(/Observation/);
    await expect(page.locator(".metar-hint")).toContainText("Views: limited");
    await expect(page.locator(".metar-hint")).toContainText("Views: likely open");

    await page.unroute("https://india-intel-worker.darshancalendar.workers.dev/v1/public/metar");
    await page.route("https://india-intel-worker.darshancalendar.workers.dev/v1/public/metar", (route) => route.abort());
    await page.getByRole("button", { name: /Chennai → Dubai/ }).click();
    await expect(page.locator(".verdict h2")).toBeVisible();
    await expect(page.locator(".metar-hint")).toHaveCount(0);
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

  test("restores a train-database station from a shared URL", async ({ page }) => {
    await page.goto("/?mode=train&from=station-kmt&to=station-bza&date=2026-12-25&time=08:00&dur=180&pref=shade");
    await expect(page.locator(".place-field input").nth(0)).toHaveValue(/KMT|Khammam/i);
    await expect(page.locator(".place-field input").nth(1)).toHaveValue(/BZA|Vijayawada/i);
    await expect(page.locator('input[type="number"]')).toHaveValue("180");
    await expect(page.locator(".verdict h2")).toBeVisible();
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

  test("opens golden-hour moments, shows computed sunrise or sunset, and downloads an .ics reminder", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "SunSeat pages" })).toBeVisible();
    await page.locator('input[type="date"]').fill("2027-01-02");
    await page.locator('input[type="time"]').fill("13:30");
    await page.getByRole("link", { name: "Golden-hour moments" }).click();
    await expect(page).toHaveURL(/\/golden-hour/);
    await expect(page.getByRole("heading", { level: 1, name: "Golden-hour moments" })).toBeVisible();
    await expect(page.locator(".golden-hour-panel")).toContainText(/Sunset|Sunrise/);
    await expect(page.locator(".golden-hour-panel")).toContainText(/window|near/i);
    await expect(page.locator(".golden-hour-panel")).toContainText("NOAA solar-position");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Remind me" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.ics$/);
    const dest = "/tmp/sunseat-e2e-golden-hour.ics";
    await download.saveAs(dest);
    const ics = fs.readFileSync(dest, "utf8");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:-PT10M");
    expect(ics).toContain("DTSTART:");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    const seo = await page.request.get("/golden-hour/index.html");
    expect(seo.ok()).toBeTruthy();
    const seoHtml = await seo.text();
    expect(seoHtml).toContain("Golden-hour moments — sunrise and sunset on your route | SunSeat");
    expect(seoHtml).toContain('rel="canonical" href="https://getsunseat.pages.dev/golden-hour"');
    expect(seoHtml).toContain('name="google-site-verification"');

    await page.goto("/golden-hour/");
    await expect(page.getByRole("heading", { level: 1, name: "Golden-hour moments" })).toBeVisible();
    await expect(page).toHaveTitle(/Golden-hour moments/);
  });

  test("shows one more-free-tools footer on home and golden-hour", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ["/", "/golden-hour"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: path === "/" ? "SunSeat" : "Golden-hour moments", exact: true })).toBeVisible();
      await expect(page.locator("details.more-free-tools")).toHaveCount(1);
      await expect(page.locator("#static-more-free-tools")).toHaveCount(0);
      const tools = page.locator("details.more-free-tools");
      await tools.locator("summary").click();
      await expect(tools.getByRole("link", { name: "SJ Tours and Travels" })).toHaveAttribute(
        "href",
        "https://www.sjtravel.in/trip-quote",
      );
      await expect(tools.getByRole("link", { name: "SunSeat" })).toHaveCount(0);
      await expect(tools.locator("a")).toHaveCount(7);
    }

    const homeHtml = await (await page.request.get("/")).text();
    const goldenHtml = await (await page.request.get("/golden-hour/index.html")).text();
    for (const html of [homeHtml, goldenHtml]) {
      expect(html).toContain("More free tools from us");
      expect(html).toContain('href="https://www.sjtravel.in/trip-quote"');
      expect(html).toContain('href="https://preppal-ugcnet.pages.dev/exam-mode/"');
      expect(html).not.toContain('href="https://getsunseat.pages.dev/golden-hour">SunSeat');
    }
  });
});
