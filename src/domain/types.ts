// Core domain model for the family graph.
//
// Design note: we link parents directly on each Person (fatherId / motherId)
// rather than using a separate "union/family" node. This is simpler and still
// handles half-siblings (different father OR mother) and single parents
// naturally. A union-node model can be layered on later for divorce/remarriage
// metadata; the kinship engine only needs parent + spouse links + birth order.

export type Gender = "M" | "F";

export interface Person {
  id: string;
  name: string;
  gender: Gender;

  /** Biological/social father (for kinship math we treat the recorded parent as the lineage parent). */
  fatherId?: string;
  motherId?: string;

  /** Current/known spouses. Marriage links are symmetric but we only require one side to be filled; the graph symmetrises. */
  spouseIds?: string[];

  /**
   * Birth order among FULL siblings (children of the same father+mother).
   * 1 = eldest. Drives elder/younger terms (periyappa vs chithappa) precisely
   * when known. When absent, the engine falls back to birthYear, then to a
   * neutral/senior default (classificatory extension).
   */
  birthOrder?: number;

  birthYear?: number;

  photoUrl?: string;
  notes?: string;
}

export interface FamilyData {
  /** Stable id of the default "me" / starting ego. */
  rootEgoId: string;
  persons: Person[];
}
