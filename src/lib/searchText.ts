export function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function compactSearch(value: string): string {
  return normalizeSearch(value).replace(/[^a-z0-9]+/g, "");
}

export function searchTokens(value: string): string[] {
  return normalizeSearch(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const next = a[i - 1] === b[j - 1] ? last : Math.min(last, prev[j], prev[j - 1]) + 1;
      last = prev[j];
      prev[j] = next;
    }
  }
  return prev[b.length];
}

export function fuzzyClose(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  const max = longest >= 8 ? 2 : longest >= 5 ? 1 : 0;
  if (max === 0 || Math.abs(a.length - b.length) > max) return false;
  return levenshtein(a, b) <= max;
}

export function tokensAllPresent(haystack: string, query: string): boolean {
  const tokens = searchTokens(query);
  if (tokens.length < 2) return false;
  const hay = normalizeSearch(haystack);
  return tokens.every((token) => hay.includes(token));
}
