import type { FamilyData } from "../domain/types";
import type { DialectId } from "../kinship/terms";

const FAMILY_KEY = "witu.family.v1";
const PREFS_KEY = "witu.prefs.v1";

export interface Prefs {
  egoId?: string;
  dialect?: DialectId;
  view?: "radial" | "tree" | "spineSplit" | "spineColumn";
  density?: "focus" | "all";
  links?: boolean;
  precise?: boolean;
}

export function loadFamily(): FamilyData | null {
  try {
    const raw = localStorage.getItem(FAMILY_KEY);
    return raw ? (JSON.parse(raw) as FamilyData) : null;
  } catch {
    return null;
  }
}

export function saveFamily(data: FamilyData): void {
  try {
    localStorage.setItem(FAMILY_KEY, JSON.stringify(data));
  } catch {
    /* quota / private mode — ignore, data stays in memory */
  }
}

export function clearFamily(): void {
  try {
    localStorage.removeItem(FAMILY_KEY);
  } catch {
    /* ignore */
  }
}

export function loadPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") as Prefs;
  } catch {
    return {};
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

/** Trigger a download of the current family as a JSON file. */
export function exportFamily(data: FamilyData, filename = "family.json"): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Parse + validate family JSON text (schema + referential integrity). */
export function parseFamily(text: string): FamilyData {
  const data = JSON.parse(text) as FamilyData;
  if (!data || !Array.isArray(data.persons) || typeof data.rootEgoId !== "string") {
    throw new Error("Not a valid family file (expected { rootEgoId, persons: [] }).");
  }
  if (!data.persons.some((p) => p.id === data.rootEgoId)) {
    throw new Error("rootEgoId does not match any person in the file.");
  }
  // Referential integrity — surface friendly errors at import time rather than
  // later when the graph is built or a missing id is dereferenced.
  const ids = new Set(data.persons.map((p) => p.id));
  if (ids.size !== data.persons.length) throw new Error("Duplicate person ids in the file.");
  for (const p of data.persons) {
    for (const ref of [p.fatherId, p.motherId, ...(p.spouseIds ?? [])]) {
      if (ref && !ids.has(ref)) {
        throw new Error(`Person "${p.id}" references an unknown id "${ref}".`);
      }
    }
  }
  return data;
}

/** Parse + lightly validate an imported family JSON file. */
export function importFamily(file: File): Promise<FamilyData> {
  return file.text().then(parseFamily);
}

/** Turn a GitHub gist *page* URL into its raw URL; pass other URLs through. */
export function gistToRaw(url: string): string {
  const u = url.trim();
  const m = u.match(/^https?:\/\/gist\.github\.com\/([^/]+)\/([0-9a-f]+)/i);
  return m ? `https://gist.githubusercontent.com/${m[1]}/${m[2]}/raw` : u;
}

/** Fetch + validate a family JSON from a raw URL or a GitHub gist URL. */
export async function importFamilyFromUrl(url: string): Promise<FamilyData> {
  const res = await fetch(gistToRaw(url));
  if (!res.ok) throw new Error(`Could not fetch (${res.status})`);
  return parseFamily(await res.text());
}
