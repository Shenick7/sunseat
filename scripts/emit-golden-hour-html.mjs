import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const indexPath = join(dist, "index.html");
const html = readFileSync(indexPath, "utf8");

const replacements = [
  [
    "<title>SunSeat — Which side of the train, bus, or flight to sit for shade or views</title>",
    "<title>Golden-hour moments — sunrise and sunset on your route | SunSeat</title>",
  ],
  [
    'content="SunSeat tells you which window seat to book for shade, sunrise, sunset, or scenic views on trains, buses, and flights. Free, offline-capable solar calculator. No login."',
    'content="See when sunrise, sunset, and golden hour fall on your train, bus, or flight — local time, place on the route, and which window. Free NOAA solar calculation. No login."',
  ],
  ['<link rel="canonical" href="https://getsunseat.pages.dev/" />', '<link rel="canonical" href="https://getsunseat.pages.dev/golden-hour" />'],
  ['<meta property="og:url" content="https://getsunseat.pages.dev/" />', '<meta property="og:url" content="https://getsunseat.pages.dev/golden-hour" />'],
  [
    '<meta property="og:title" content="SunSeat — A Shenick Jain Product" />',
    '<meta property="og:title" content="Golden-hour moments — SunSeat" />',
  ],
  [
    'content="Find the shaded window seat or the sunrise, sunset, and scenic side on Indian trains, buses, and flights."',
    'content="Timeline of sunrise, sunset, and golden hour on your planned journey, with window side, calendar reminders, and a shareable summary."',
  ],
  [
    '<meta name="twitter:title" content="SunSeat — A Shenick Jain Product" />',
    '<meta name="twitter:title" content="Golden-hour moments — SunSeat" />',
  ],
  [
    'content="Which window seat avoids sunlight? SunSeat calculates shade, sunrise, sunset, and scenic views for trains, buses, and flights."',
    'content="When will you see sunrise or sunset on this trip? SunSeat computes golden-hour moments from NOAA solar geometry along the route."',
  ],
];

let next = html;
for (const [from, to] of replacements) {
  if (!next.includes(from)) {
    throw new Error(`Golden-hour HTML emit missed expected snippet: ${from}`);
  }
  next = next.replace(from, to);
}

if (!next.includes('name="google-site-verification"')) {
  throw new Error("Golden-hour HTML must keep Google verification tags");
}

const outDir = join(dist, "golden-hour");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "index.html"), next);
