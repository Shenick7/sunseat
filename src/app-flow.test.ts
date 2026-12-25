// @vitest-environment jsdom
import { test, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";

test("picking train 12639 uses its real halts and timetable duration; bus preset resets layout", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as any;
  globalThis.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.startsWith("/data/")) return new Response(readFileSync("public" + u, "utf8"), { status: 200 });
    return new Response("{}", { status: 503 });
  }) as any;
  const errors: string[] = [];
  const origErr = console.error; console.error = (...a: any[]) => { errors.push(a.map(String).join(" ")); };
  const { default: App } = await import("./App");
  const el = document.createElement("div"); document.body.appendChild(el);
  await act(async () => { createRoot(el).render(createElement(App)); });
  const input = el.querySelector('input[aria-controls="train-search-list"]') as HTMLInputElement;
  await act(async () => { input.focus(); input.dispatchEvent(new FocusEvent("focus", { bubbles: true })); input.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); });
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { setter.call(input, "12639"); input.dispatchEvent(new Event("input", { bubbles: true })); });
  const btn = [...el.querySelectorAll("#train-search-list button")][0] as HTMLButtonElement;
  await act(async () => { btn.click(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  const text = el.textContent ?? "";
  expect(text).toContain("Real timetable halts");
  expect(text).toContain("Duration from the official timetable");
  // bus preset
  const busPreset = [...el.querySelectorAll("button")].find((b) => b.textContent?.includes("Chennai → Tirupati")) as HTMLButtonElement;
  await act(async () => { busPreset.click(); });
  expect(window.location.search).not.toContain("layout=sl");
  console.error = origErr;
});
