export type AppPage = "home" | "golden-hour";

export const GOLDEN_HOUR_PATH = "/golden-hour";

export function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function pageFromPath(pathname: string): AppPage {
  return normalizePath(pathname) === GOLDEN_HOUR_PATH ? "golden-hour" : "home";
}

export function pathForPage(page: AppPage): string {
  return page === "golden-hour" ? GOLDEN_HOUR_PATH : "/";
}
