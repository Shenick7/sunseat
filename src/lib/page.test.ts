import { describe, expect, it } from "vitest";
import { pageFromPath, pathForPage } from "./page";
import { shareUrlFromState } from "./shareUrl";

describe("golden-hour route", () => {
  it("recognises the dedicated path with or without a trailing slash", () => {
    expect(pageFromPath("/golden-hour")).toBe("golden-hour");
    expect(pageFromPath("/golden-hour/")).toBe("golden-hour");
    expect(pageFromPath("/")).toBe("home");
    expect(pageFromPath("/index.html")).toBe("home");
  });

  it("builds a share URL that stays on the golden-hour page", () => {
    const url = shareUrlFromState(
      {
        mode: "train",
        originId: "station-mas",
        destId: "station-sbc",
        date: "2027-01-02",
        time: "13:30",
        durationMin: 390,
        priority: "views",
        layoutId: "sl",
      },
      "https://getsunseat.pages.dev",
      pathForPage("golden-hour"),
    );
    expect(url.startsWith("https://getsunseat.pages.dev/golden-hour?")).toBe(true);
    expect(url).toContain("from=station-mas");
  });
});
