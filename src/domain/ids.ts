/**
 * Generate a human-readable, UNIQUE person id from a name.
 * Ids are the primary key referenced by fatherId/motherId/spouseIds and indexed
 * by the graph, so they must be unique — we slugify the name and append a number
 * on collision ("asha", "asha-2", …). Ids are stable once created; renaming
 * a person does not change their id (which would break references).
 */
export function slugId(name: string, existing: Iterable<string>): string {
  const taken = new Set(existing);
  const base =
    name
      .trim()
      .toLowerCase()
      // keep Unicode letters/numbers (so e.g. Tamil-script names stay readable
      // instead of all collapsing to "person"); collapse other runs to a hyphen
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "person";
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}
