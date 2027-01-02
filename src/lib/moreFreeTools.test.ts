import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import { hi } from "../i18n/hi";
import { ta } from "../i18n/ta";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const indexHtml = readFileSync(join(root, "index.html"), "utf8");
const emitScript = readFileSync(join(root, "scripts/emit-golden-hour-html.mjs"), "utf8");

const OTHER_TOOLS = [
  "https://www.sjtravel.in/trip-quote",
  "https://aikitstart.com/tool-finder",
  "https://darshanslot.pages.dev/ttd-alerts/",
  "https://raahvue.pages.dev/share",
  "https://bharatbuild-site.pages.dev/near-me",
  "https://shieldindia.pages.dev/scam-checker/",
  "https://preppal-ugcnet.pages.dev/exam-mode/",
];

describe("more free tools footer", () => {
  it("puts the other seven tools in source HTML and omits SunSeat", () => {
    expect(indexHtml).toContain('id="static-more-free-tools"');
    expect(indexHtml).toContain("<summary>More free tools from us</summary>");
    expect(indexHtml).toContain('<details class="more-free-tools">');
    for (const href of OTHER_TOOLS) {
      expect(indexHtml).toContain(`<a href="${href}">`);
    }
    expect(indexHtml).not.toContain('href="https://getsunseat.pages.dev/golden-hour"');
    expect(indexHtml).not.toMatch(/nofollow|utm_/i);
    const start = indexHtml.indexOf('id="static-more-free-tools"');
    const block = indexHtml.slice(start, indexHtml.indexOf("</footer>", start));
    expect(block).not.toContain("<script");
    expect(block).not.toContain("getsunseat.pages.dev/golden-hour");
  });

  it("leaves the golden-hour head snippets that the emit script replaces unchanged", () => {
    expect(indexHtml).toContain(
      "<title>SunSeat — Which side of the train, bus, or flight to sit for shade or views</title>",
    );
    expect(indexHtml).toContain('<link rel="canonical" href="https://getsunseat.pages.dev/" />');
    expect(indexHtml).toContain('<meta property="og:url" content="https://getsunseat.pages.dev/" />');
    expect(emitScript).toContain(
      "<title>SunSeat — Which side of the train, bus, or flight to sit for shade or views</title>",
    );
    expect(emitScript).toContain('<link rel="canonical" href="https://getsunseat.pages.dev/" />');
  });
});

describe("privacy and analytics headers", () => {
  it("allows the Cloudflare Web Analytics beacon without adding a manual snippet", () => {
    const headers = readFileSync(join(root, "public/_headers"), "utf8");
    expect(headers).toContain("https://static.cloudflareinsights.com/beacon.min.js");
    expect(headers).toContain("https://cloudflareinsights.com");
    expect(indexHtml).not.toContain("cloudflareinsights.com");
    expect(indexHtml).not.toContain("beacon.min.js");
  });

  it("describes Cloudflare Web Analytics honestly in every language", () => {
    expect(en.privacyBody).toContain("Cloudflare Web Analytics");
    expect(en.privacyBody).toContain("no cookies, no cross-site tracking, aggregate page-view counts only");
    expect(en.privacyBody).not.toMatch(/no tracking, analytics/i);
    expect(hi.privacyBody).toContain("Cloudflare Web Analytics");
    expect(hi.privacyBody).toContain("कोई कुकी नहीं");
    expect(hi.privacyBody).not.toContain("कोई ट्रैकिंग, एनालिटिक्स");
    expect(ta.privacyBody).toContain("Cloudflare Web Analytics");
    expect(ta.privacyBody).toContain("குக்கீகள் இல்லை");
    expect(ta.privacyBody).not.toContain("கண்காணிப்பு, பகுப்பாய்வு");
    for (const body of [en.privacyBody, hi.privacyBody, ta.privacyBody]) {
      expect(body).toContain("Open-Meteo");
    }
  });
});
