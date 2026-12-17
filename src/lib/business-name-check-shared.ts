/**
 * Business name detection — shared (client-safe) types, constants and
 * normalization helpers. Database logic lives in `business-name-check.ts`.
 */

export type BusinessNameCheckLevel = "GREEN" | "YELLOW" | "RED";
export type BusinessNameMatchKind = "EXACT" | "SIMILAR";

export const BUSINESS_NAME_CONTACT_BPLO_MESSAGE =
  "Your entered business name matches an existing business record that may have an unresolved status, flagged case, or unsettled obligation. Please contact the Business Permits and Licensing Office (BPLO) for verification and further assistance before proceeding with your application.";

export const BUSINESS_NAME_LEVEL_TITLES: Record<BusinessNameCheckLevel, string> = {
  GREEN: "No matching record found. You may proceed.",
  YELLOW: "Similar business name detected. BPLO verification required.",
  RED: "Existing business match or unresolved record detected.",
};

export const BUSINESS_NAME_CHECK_MIN_LENGTH = 2;
export const BUSINESS_NAME_CHECK_MAX_LENGTH = 100;

/** Applicant-safe match: name and public registration status only. */
export interface ApplicantBusinessNameMatch {
  businessName: string;
  matchKind: BusinessNameMatchKind;
  registrationStatus: string;
  isOwnRecord: boolean;
}

export interface ApplicantBusinessNameCheckResult {
  level: BusinessNameCheckLevel;
  title: string;
  message: string | null;
  contactBplo: boolean;
  /** True when submission is blocked until BPLO verification. */
  blocksSubmission: boolean;
  clearedByBplo: boolean;
  hint: string | null;
  matches: ApplicantBusinessNameMatch[];
}

const GENERIC_NAME_TOKENS = new Set([
  "the",
  "and",
  "inc",
  "incorporated",
  "corp",
  "corporation",
  "co",
  "company",
  "ltd",
  "limited",
  "opc",
  "llc",
  "enterprise",
  "enterprises",
  "ent",
  "trading",
  "store",
  "shop",
  "sari",
  "general",
  "merchandise",
  "services",
  "service",
]);

function tokenize(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * Exact-match key: ignores capitalization, spacing and punctuation.
 * "ABC  Store", "abc store" and "A.B.C. Store" all produce "abcstore".
 */
export function businessNameExactKey(value: unknown): string {
  return tokenize(value).join("");
}

/** Core tokens with generic words (Inc, Corp, Store, Enterprises…) removed. */
export function businessNameCoreTokens(value: unknown): string[] {
  const tokens = tokenize(value);
  const core = tokens.filter((token) => !GENERIC_NAME_TOKENS.has(token));
  return core.length > 0 ? core : tokens;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Returns a similarity score in [0, 1] between two business names.
 * 1 means an exact (normalized) match.
 */
export function businessNameSimilarity(a: unknown, b: unknown): number {
  const exactA = businessNameExactKey(a);
  const exactB = businessNameExactKey(b);
  if (!exactA || !exactB) return 0;
  if (exactA === exactB) return 1;

  const coreTokensA = businessNameCoreTokens(a);
  const coreTokensB = businessNameCoreTokens(b);
  const coreA = coreTokensA.join("");
  const coreB = coreTokensB.join("");
  if (coreA && coreA === coreB) return 0.95;

  const longest = Math.max(coreA.length, coreB.length);
  const editRatio = longest > 0 ? 1 - levenshtein(coreA, coreB) / longest : 0;

  const setA = new Set(coreTokensA);
  const setB = new Set(coreTokensB);
  const shared = [...setA].filter((token) => setB.has(token)).length;
  const union = new Set([...setA, ...setB]).size;
  const jaccard = union > 0 ? shared / union : 0;

  return Math.max(editRatio, jaccard);
}

/** Minimum similarity treated as a "similar" name (below 1 = exact). */
export const SIMILAR_NAME_THRESHOLD = 0.8;
