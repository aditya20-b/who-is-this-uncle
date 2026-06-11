import type { Gender } from "../domain/types";
import { FamilyGraph } from "../domain/family";

/**
 * Structural classification of a blood relationship, independent of any
 * language. The term layers (English/Tamil) consume this.
 *
 * Crossness is the distinctively Dravidian dimension: walking from ego up to the
 * apex (lowest common ancestor) and back down to alter, the two "apex children"
 * (c1 on ego's branch, c2 on alter's) are siblings. If they are the SAME sex the
 * link is PARALLEL (treated as one's own lineage — sibling/parent terms,
 * unmarriageable); if OPPOSITE sex it is CROSS (maama/atthai side, marriageable).
 */
export type Crossness = "lineal" | "parallel" | "cross";
export type RelAge = "elder" | "younger" | "unknown" | "na";
export type BloodRelation = "self" | "ancestor" | "descendant" | "collateral";

export interface BloodCoordinate {
  relation: BloodRelation;
  /** Generations ego climbs to the apex. */
  up: number;
  /** Generations from apex down to alter. */
  down: number;
  /** up - down. Positive => alter is an older generation than ego. */
  generation: number;
  alterSex: Gender;
  egoSex: Gender;
  crossness: Crossness;
  /** True only when ego and alter are co-children of the apex (gen 0, up==down==1). */
  isSibling: boolean;
  relAge: RelAge;
  apexId?: string;
  /** Apex child on ego's branch. */
  c1Id?: string;
  /** Apex child on alter's branch (for an uncle/aunt this IS alter). */
  c2Id?: string;
  /** First link of ego's climb to the apex — gives the paternal/maternal side for precise English. */
  egoFirstStep?: "father" | "mother";
}

/** Compare two people purely by birth year. <0 => a older. 0 => unknown. */
function compareByYear(g: FamilyGraph, aId: string, bId: string): number {
  const a = g.get(aId).birthYear;
  const b = g.get(bId).birthYear;
  if (a != null && b != null) return a - b;
  return 0;
}

/**
 * The single most-salient blood relationship from ego to alter (closest), or
 * null if there is no consanguineal connection within the search depth.
 */
export function computeBlood(
  g: FamilyGraph,
  egoId: string,
  alterId: string,
): BloodCoordinate | null {
  return computeAllBlood(g, egoId, alterId)[0] ?? null;
}

/**
 * ALL distinct blood relationships from ego to alter, ordered by closeness.
 * Under cross-cousin marriage two people are routinely related more than one
 * way; this surfaces each distinct (up, down, crossness, generation) signature.
 */
export function computeAllBlood(
  g: FamilyGraph,
  egoId: string,
  alterId: string,
): BloodCoordinate[] {
  const egoSex = g.genderOf(egoId);
  const alterSex = g.genderOf(alterId);

  if (egoId === alterId) {
    return [
      {
        relation: "self",
        up: 0,
        down: 0,
        generation: 0,
        alterSex,
        egoSex,
        crossness: "lineal",
        isSibling: false,
        relAge: "na",
      },
    ];
  }

  const egoAnc = g.ancestors(egoId);
  const alterAnc = g.ancestors(alterId);

  // alter is a direct ancestor of ego (parent, grandparent, ...).
  const alterAsAncestor = egoAnc.get(alterId);
  if (alterAsAncestor) {
    return [
      {
        relation: "ancestor",
        up: alterAsAncestor.depth,
        down: 0,
        generation: alterAsAncestor.depth,
        alterSex,
        egoSex,
        crossness: "lineal",
        isSibling: false,
        relAge: "na",
        egoFirstStep: alterAsAncestor.path[0],
      },
    ];
  }

  // ego is a direct ancestor of alter => alter is a descendant of ego.
  const egoAsAncestor = alterAnc.get(egoId);
  if (egoAsAncestor) {
    return [
      {
        relation: "descendant",
        up: 0,
        down: egoAsAncestor.depth,
        generation: -egoAsAncestor.depth,
        alterSex,
        egoSex,
        crossness: "lineal",
        isSibling: false,
        relAge: "na",
      },
    ];
  }

  // Collateral: every apex where ego's and alter's branches diverge through
  // DIFFERENT children is a distinct relationship. Higher common ancestors that
  // sit above the true divergence reuse the same apex-child and are skipped.
  const cands: Array<{
    up: number;
    down: number;
    apexId: string;
    c1: string;
    c2: string;
    egoFirstStep: "father" | "mother";
  }> = [];
  for (const [apexId, egoHit] of egoAnc) {
    const alterHit = alterAnc.get(apexId);
    if (!alterHit) continue;
    if (egoHit.apexChildId === alterHit.apexChildId) continue;
    cands.push({
      up: egoHit.depth,
      down: alterHit.depth,
      apexId,
      c1: egoHit.apexChildId,
      c2: alterHit.apexChildId,
      egoFirstStep: egoHit.path[0],
    });
  }
  cands.sort((a, b) => a.up + a.down - (b.up + b.down));

  const seen = new Set<string>();
  const out: BloodCoordinate[] = [];
  for (const cand of cands) {
    const coord = buildCollateral(g, egoId, alterId, cand, egoSex, alterSex);
    const sig = `${coord.up}|${coord.down}|${coord.crossness}|${coord.generation}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(coord);
  }
  return out;
}

function buildCollateral(
  g: FamilyGraph,
  egoId: string,
  alterId: string,
  cand: { up: number; down: number; apexId: string; c1: string; c2: string; egoFirstStep: "father" | "mother" },
  egoSex: BloodCoordinate["egoSex"],
  alterSex: BloodCoordinate["alterSex"],
): BloodCoordinate {
  const { up, down, apexId, c1, c2 } = cand;
  const generation = up - down;
  const isSibling = up === 1 && down === 1;
  // Crossness is the sex relationship of the two "apex children" (the linking
  // siblings). For ego's OWN siblings the apex children are ego and alter
  // themselves, where a brother/sister pair is opposite-sex but is NOT "cross" —
  // siblings are definitionally parallel. So force parallel for the sibling case.
  // (For nephews/nieces, where c1 is still ego, the cross/parallel distinction
  // genuinely does apply and is computed normally.)
  const crossness: Crossness = isSibling
    ? "parallel"
    : g.genderOf(c1) === g.genderOf(c2)
      ? "parallel"
      : "cross";

  const relAge = computeRelAge(g, { egoId, alterId, up, down, generation, isSibling, c1, c2 });

  return {
    relation: "collateral",
    up,
    down,
    generation,
    alterSex,
    egoSex,
    crossness,
    isSibling,
    relAge,
    apexId,
    c1Id: c1,
    c2Id: c2,
    egoFirstStep: cand.egoFirstStep,
  };
}

function computeRelAge(
  g: FamilyGraph,
  ctx: {
    egoId: string;
    alterId: string;
    up: number;
    down: number;
    generation: number;
    isSibling: boolean;
    c1: string;
    c2: string;
  },
): RelAge {
  const { egoId, alterId, up, down, generation, isSibling, c1, c2 } = ctx;

  // Own generation.
  if (generation === 0) {
    if (isSibling) {
      const s = g.seniority(alterId, egoId); // birthOrder among full siblings
      if (s !== 0) return s < 0 ? "elder" : "younger";
    }
    const y = compareByYear(g, alterId, egoId);
    if (y !== 0) return y < 0 ? "elder" : "younger";
    return "unknown";
  }

  // Parent generation, one step down from apex (uncle/aunt): compare the
  // uncle/aunt (c2) against ego's own parent (c1) — they are co-children of the
  // apex, so birth order applies. periya- if elder than parent, chitha- if younger.
  if (generation === 1 && up === 2 && down === 1) {
    const s = g.seniority(c2, c1);
    if (s !== 0) return s < 0 ? "elder" : "younger";
    const y = compareByYear(g, c2, c1);
    if (y !== 0) return y < 0 ? "elder" : "younger";
    return "unknown";
  }

  return "na";
}
