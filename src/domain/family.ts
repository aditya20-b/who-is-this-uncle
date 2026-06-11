import type { FamilyData, Gender, Person } from "./types";

/**
 * In-memory family graph with the traversal primitives the kinship engine needs.
 *
 * Design is informed by Gramps' proven relationship algorithm (two ancestor
 * maps -> common-ancestor intersection -> per-link path codes), reimplemented
 * clean-room in TypeScript and extended with per-sibling-link birth order so we
 * can compute BOTH cross/parallel AND elder/younger — the distinction Gramps'
 * representation cannot carry.
 */

/** One step upward from a person toward an ancestor. */
export type ParentLink = "father" | "mother";

/** An ancestor reached while walking up from a start person. */
export interface AncestorHit {
  /** The ancestor's id. */
  id: string;
  /** Number of generations up from the start person (parent = 1). */
  depth: number;
  /**
   * The ancestor's child that lies on the path back toward the start person
   * (i.e. the "apex child" on this branch). For depth 1 this is the start
   * person themselves.
   */
  apexChildId: string;
  /** Sequence of parent links taken from start person up to this ancestor. */
  path: ParentLink[];
}

export class FamilyGraph {
  private byId = new Map<string, Person>();
  private childrenByParent = new Map<string, string[]>();
  readonly data: FamilyData;

  constructor(data: FamilyData) {
    this.data = data;
    for (const p of data.persons) {
      if (this.byId.has(p.id)) {
        throw new Error(`Duplicate person id: ${p.id}`);
      }
      this.byId.set(p.id, p);
    }
    // Build child index and symmetrise spouse links.
    for (const p of data.persons) {
      for (const parentId of [p.fatherId, p.motherId]) {
        if (!parentId) continue;
        if (!this.byId.has(parentId)) {
          throw new Error(`Person ${p.id} references missing parent ${parentId}`);
        }
        const arr = this.childrenByParent.get(parentId) ?? [];
        arr.push(p.id);
        this.childrenByParent.set(parentId, arr);
      }
    }
  }

  has(id: string): boolean {
    return this.byId.has(id);
  }

  get(id: string): Person {
    const p = this.byId.get(id);
    if (!p) throw new Error(`Unknown person id: ${id}`);
    return p;
  }

  genderOf(id: string): Gender {
    return this.get(id).gender;
  }

  parentsOf(id: string): { fatherId?: string; motherId?: string } {
    const p = this.get(id);
    return { fatherId: p.fatherId, motherId: p.motherId };
  }

  childrenOf(id: string): string[] {
    return this.childrenByParent.get(id) ?? [];
  }

  /** Spouses, resolved symmetrically (A lists B, or B lists A). */
  spousesOf(id: string): string[] {
    const set = new Set<string>(this.get(id).spouseIds ?? []);
    for (const other of this.byId.values()) {
      if (other.spouseIds?.includes(id)) set.add(other.id);
    }
    set.delete(id);
    // Defensive: drop any spouse id that doesn't resolve to a real person so a
    // dangling reference can never crash a later get().
    return [...set].filter((sid) => this.byId.has(sid));
  }

  areSpouses(a: string, b: string): boolean {
    return this.spousesOf(a).includes(b);
  }

  /**
   * Full siblings share BOTH parents; half siblings share exactly one.
   * Returns siblings excluding the person themselves.
   */
  siblingsOf(id: string, kind: "full" | "any" = "any"): string[] {
    const { fatherId, motherId } = this.parentsOf(id);
    if (!fatherId && !motherId) return [];
    const out = new Set<string>();
    for (const candidate of this.byId.values()) {
      if (candidate.id === id) continue;
      const sharesFather = !!fatherId && candidate.fatherId === fatherId;
      const sharesMother = !!motherId && candidate.motherId === motherId;
      if (kind === "full") {
        if (sharesFather && sharesMother) out.add(candidate.id);
      } else if (sharesFather || sharesMother) {
        out.add(candidate.id);
      }
    }
    return [...out];
  }

  /**
   * Walk up from `startId`, returning every ancestor with its minimal depth,
   * the apex-child on the branch, and the parent-link path. Capped by maxDepth
   * to bound pathological inputs.
   */
  ancestors(startId: string, maxDepth = 25): Map<string, AncestorHit> {
    const out = new Map<string, AncestorHit>();
    type Frame = { id: string; depth: number; apexChildId: string; path: ParentLink[] };
    const queue: Frame[] = [];
    const seed = this.get(startId);
    if (seed.fatherId)
      queue.push({ id: seed.fatherId, depth: 1, apexChildId: startId, path: ["father"] });
    if (seed.motherId)
      queue.push({ id: seed.motherId, depth: 1, apexChildId: startId, path: ["mother"] });

    while (queue.length) {
      const frame = queue.shift()!;
      const existing = out.get(frame.id);
      if (existing && existing.depth <= frame.depth) continue;
      out.set(frame.id, {
        id: frame.id,
        depth: frame.depth,
        apexChildId: frame.apexChildId,
        path: frame.path,
      });
      if (frame.depth >= maxDepth) continue;
      const parents = this.parentsOf(frame.id);
      if (parents.fatherId)
        queue.push({
          id: parents.fatherId,
          depth: frame.depth + 1,
          apexChildId: frame.id,
          path: [...frame.path, "father"],
        });
      if (parents.motherId)
        queue.push({
          id: parents.motherId,
          depth: frame.depth + 1,
          apexChildId: frame.id,
          path: [...frame.path, "mother"],
        });
    }
    return out;
  }

  /** True only if both people share the SAME father AND the SAME mother. */
  areFullSiblings(aId: string, bId: string): boolean {
    const a = this.get(aId);
    const b = this.get(bId);
    return (
      a.fatherId != null &&
      a.fatherId === b.fatherId &&
      a.motherId != null &&
      a.motherId === b.motherId
    );
  }

  /**
   * Compare two people by seniority. Returns negative if `a` is elder, positive
   * if `a` is younger, 0 if unknown. (Lower birthOrder / earlier year = elder.)
   *
   * birthOrder is only meaningful AMONG FULL SIBLINGS, so we only trust it when
   * the two people actually share both parents; otherwise we fall back to
   * birthYear. This prevents half-siblings (who can each be birthOrder 1 under
   * different parents) from being compared by an incomparable index.
   */
  seniority(aId: string, bId: string): number {
    const a = this.get(aId);
    const b = this.get(bId);
    if (a.birthOrder != null && b.birthOrder != null && this.areFullSiblings(aId, bId)) {
      return a.birthOrder - b.birthOrder;
    }
    if (a.birthYear != null && b.birthYear != null) return a.birthYear - b.birthYear;
    return 0;
  }
}
