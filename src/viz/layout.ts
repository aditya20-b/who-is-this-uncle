import type { FamilyGraph } from "../domain/family";
import type { KinshipEngine } from "../kinship/engine";
import { computeBlood } from "../kinship/coordinate";
import type { KinResult } from "../kinship/result";

export type Side = "paternal" | "maternal" | "own" | "spouse";

export interface LayoutNode {
  id: string;
  name: string;
  x: number;
  y: number;
  g: number;
  level: number;
  side: Side;
  rel: KinResult;
  isEgo: boolean;
}

export interface Layout {
  nodes: LayoutNode[];
  byId: Map<string, LayoutNode>;
  rings: { r: number; level: number }[];
}

export interface Link {
  from: LayoutNode;
  to: LayoutNode;
}

/** Which people to render given the focus/all density setting. null = everyone. */
export function visibleSet(
  graph: FamilyGraph,
  engine: KinshipEngine,
  egoId: string,
  density: "focus" | "all",
): Set<string> | null {
  if (density === "all") return null;
  const set = new Set<string>([egoId]);
  for (const p of graph.data.persons) {
    if (Math.abs(engine.relationship(egoId, p.id).generation) <= 1) set.add(p.id);
  }
  return set;
}

/** Parent→child links among the laid-out nodes (both endpoints must be present). */
export function familyLinks(graph: FamilyGraph, byId: Map<string, LayoutNode>): Link[] {
  const links: Link[] = [];
  for (const child of byId.values()) {
    const { fatherId, motherId } = graph.parentsOf(child.id);
    for (const pid of [fatherId, motherId]) {
      if (pid && byId.has(pid)) links.push({ from: byId.get(pid)!, to: child });
    }
  }
  return links;
}

function side(graph: FamilyGraph, egoId: string, id: string): Side {
  if (id === egoId) return "own";
  const bc = computeBlood(graph, egoId, id);
  if (bc?.egoFirstStep === "father") return "paternal";
  if (bc?.egoFirstStep === "mother") return "maternal";
  return bc ? "own" : "spouse";
}

const RING = 210;
const radiusFor = (g: number) => {
  const level = Math.abs(g);
  return level === 0 ? RING * 1.15 : RING * (1.0 + level * 1.0);
};

/** Half-arc (radians) needed to seat `n` nodes ~96px apart at the given radius,
 *  capped just short of a full circle so a crowded generation wraps around
 *  rather than overlapping. */
function halfSpanFor(n: number, radius: number): number {
  if (n <= 1) return 0;
  const gap = 96 / radius;
  return Math.min(Math.PI * 0.92, ((n - 1) * gap) / 2);
}

function sideOrder(s: Side): number {
  return { paternal: 0, own: 1, maternal: 2, spouse: 3 }[s];
}

/** Ego-centric radial layout: ego at centre, ancestors fan up, descendants
 *  down, same-generation kin to the sides; ring radius = generational distance. */
export function computeLayout(
  graph: FamilyGraph,
  engine: KinshipEngine,
  egoId: string,
  include?: Set<string> | null,
): Layout {
  const ego = graph.get(egoId);
  const nodes: LayoutNode[] = [
    {
      id: egoId,
      name: ego.name,
      x: 0,
      y: 0,
      g: 0,
      level: 0,
      side: "own",
      rel: engine.relationship(egoId, egoId),
      isEgo: true,
    },
  ];

  interface Tmp {
    id: string;
    name: string;
    g: number;
    side: Side;
    rel: KinResult;
  }
  const others: Tmp[] = [];
  for (const p of graph.data.persons) {
    if (p.id === egoId) continue;
    if (include && !include.has(p.id)) continue;
    const rel = engine.relationship(egoId, p.id);
    others.push({ id: p.id, name: p.name, g: rel.generation, side: side(graph, egoId, p.id), rel });
  }

  // Bucket by zone (anc / desc / peer) and generation.
  const groups = new Map<string, Tmp[]>();
  for (const t of others) {
    const zone = t.g > 0 ? "anc" : t.g < 0 ? "desc" : "peer";
    const key = `${zone}|${t.g}`;
    const arr = groups.get(key);
    if (arr) arr.push(t);
    else groups.set(key, [t]);
  }

  const place = (members: Tmp[], center: number, r: number) => {
    members.sort((a, b) => sideOrder(a.side) - sideOrder(b.side) || a.name.localeCompare(b.name));
    const n = members.length;
    const halfSpan = halfSpanFor(n, r);
    members.forEach((m, i) => {
      const t = n === 1 ? center : center - halfSpan + (2 * halfSpan * i) / (n - 1);
      nodes.push({
        id: m.id,
        name: m.name,
        x: Math.cos(t) * r,
        y: Math.sin(t) * r,
        g: m.g,
        level: Math.abs(m.g),
        side: m.side,
        rel: m.rel,
        isEgo: false,
      });
    });
  };

  const TOP = -Math.PI / 2;
  const BOTTOM = Math.PI / 2;
  for (const [key, members] of groups) {
    const zone = key.split("|")[0];
    const r = radiusFor(members[0].g);
    if (zone === "anc") place(members, TOP, r);
    else if (zone === "desc") place(members, BOTTOM, r);
    else {
      // peers: paternal/own to the left (≈180°), maternal/spouse to the right (≈0°)
      const left = members.filter((m) => m.side === "paternal" || m.side === "own");
      const right = members.filter((m) => m.side === "maternal" || m.side === "spouse");
      place(left, Math.PI, r);
      place(right, 0, r);
    }
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const maxLevel = Math.max(1, ...nodes.map((n) => n.level));
  const rings = Array.from({ length: maxLevel }, (_, i) => ({ level: i + 1, r: radiusFor(i + 1) }));
  return { nodes, byId, rings };
}

/** Tidy top-down tree: one row per generation (ancestors up, descendants down).
 *  Children are grouped into sibships and each sibship is centred under its
 *  parents — processed top-down so every person's parents are already placed. */
export function computeTreeLayout(
  graph: FamilyGraph,
  engine: KinshipEngine,
  egoId: string,
  include?: Set<string> | null,
): Layout {
  const ROW = 188;
  const COL = 150;
  interface T {
    id: string;
    name: string;
    g: number;
    side: Side;
    rel: LayoutNode["rel"];
  }
  const items: T[] = [];
  for (const p of graph.data.persons) {
    if (include && p.id !== egoId && !include.has(p.id)) continue;
    const rel = engine.relationship(egoId, p.id);
    items.push({ id: p.id, name: p.name, g: rel.generation, side: side(graph, egoId, p.id), rel });
  }
  const idSet = new Set(items.map((i) => i.id));

  const rows = new Map<number, T[]>();
  for (const it of items) {
    const arr = rows.get(it.g);
    if (arr) arr.push(it);
    else rows.set(it.g, [it]);
  }
  const gens = [...rows.keys()].sort((a, b) => b - a); // ancestors (high g) first

  const xById = new Map<string, number>();
  const nodes: LayoutNode[] = [];

  for (const g of gens) {
    const members = rows.get(g)!;
    // Group into sibships keyed by the (shown) parents.
    const sibships = new Map<string, T[]>();
    for (const m of members) {
      const { fatherId, motherId } = graph.parentsOf(m.id);
      const pf = fatherId && idSet.has(fatherId) ? fatherId : "";
      const pm = motherId && idSet.has(motherId) ? motherId : "";
      const key = pf || pm ? `${pf}|${pm}` : `solo:${m.id}`;
      const arr = sibships.get(key);
      if (arr) arr.push(m);
      else sibships.set(key, [m]);
    }

    const groups = [...sibships.values()].map((mem) => {
      mem.sort((a, b) => graph.seniority(a.id, b.id) || a.name.localeCompare(b.name));
      const { fatherId, motherId } = graph.parentsOf(mem[0].id);
      const px = [fatherId, motherId]
        .filter((p): p is string => !!p && xById.has(p))
        .map((p) => xById.get(p)!);
      const anchor = px.length ? px.reduce((a, b) => a + b, 0) / px.length : NaN;
      return { mem, anchor, side: mem[0].side };
    });
    // Order by parent position (placed sibships first, left→right), then side/name.
    groups.sort(
      (a, b) =>
        (isNaN(a.anchor) ? Infinity : a.anchor) - (isNaN(b.anchor) ? Infinity : b.anchor) ||
        sideOrder(a.side) - sideOrder(b.side) ||
        a.mem[0].name.localeCompare(b.mem[0].name),
    );

    // Sweep left→right; centre each sibship under its parents, pushing right to avoid overlap.
    let cursor = Number.NEGATIVE_INFINITY;
    for (const grp of groups) {
      const k = grp.mem.length;
      const halfW = ((k - 1) * COL) / 2;
      const wanted = isNaN(grp.anchor) ? (cursor === Number.NEGATIVE_INFINITY ? 0 : cursor + COL + halfW) : grp.anchor;
      const minCenter = cursor === Number.NEGATIVE_INFINITY ? wanted : cursor + COL + halfW;
      const center = Math.max(wanted, minCenter);
      grp.mem.forEach((m, i) => {
        const x = center - halfW + i * COL;
        xById.set(m.id, x);
        nodes.push({
          id: m.id,
          name: m.name,
          x,
          y: -g * ROW,
          g: m.g,
          level: Math.abs(m.g),
          side: m.side,
          rel: m.rel,
          isEgo: m.id === egoId,
        });
      });
      cursor = center + halfW;
    }
  }

  // Centre the whole chart horizontally on ego.
  const egoX = xById.get(egoId) ?? 0;
  for (const n of nodes) n.x -= egoX;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return { nodes, byId, rings: [] };
}

/**
 * "Lineage spine" layout: ego at centre, direct ancestors form a vertical trunk
 * going up; each ancestor's siblings hang off as a vertical stack to the side,
 * with their children just outward of them.
 *   - split=true  → father's family climbs the left, mother's the right.
 *   - split=false → single central trunk, all collaterals stacked to the right.
 */
export function computeSpineLayout(
  graph: FamilyGraph,
  engine: KinshipEngine,
  egoId: string,
  split: boolean,
  include?: Set<string> | null,
): Layout {
  const ROW = 200;
  const COUPLE = 108;
  const FORK = 170;
  const SIB_X = 190;
  const SIB_Y = 122;
  const KID_X = 165;
  const KID_Y = 98;
  const BLOCK_GAP = 30;

  const nodes: LayoutNode[] = [];
  const placed = new Set<string>();
  const vis = (id: string) => !include || id === egoId || include.has(id);
  const put = (id: string, x: number, y: number) => {
    if (placed.has(id) || !vis(id)) return;
    placed.add(id);
    const rel = engine.relationship(egoId, id);
    nodes.push({
      id,
      name: graph.get(id).name,
      x,
      y,
      g: rel.generation,
      level: Math.abs(rel.generation),
      side: side(graph, egoId, id),
      rel,
      isEgo: id === egoId,
    });
  };
  const isAncestor = new Set(graph.ancestors(egoId).keys());

  put(egoId, 0, 0);

  // Ego's own siblings — a tight vertical stack just left of centre.
  graph.siblingsOf(egoId).filter(vis).forEach((s, i, arr) => put(s, -SIB_X, (i - (arr.length - 1) / 2) * SIB_Y));

  // Ego's descendants — straight down the centre.
  const placeDesc = (id: string, depth: number) => {
    graph.childrenOf(id).filter(vis).forEach((c, i, arr) => {
      put(c, (i - (arr.length - 1) / 2) * COUPLE * 2, depth * ROW);
      placeDesc(c, depth + 1);
    });
  };
  placeDesc(egoId, 1);

  // Collaterals (siblings of a direct ancestor) + their children, stacked outward.
  const placeCollaterals = (ancestorIds: string[], depth: number, stackX: number, outSign: number) => {
    const seen = new Set<string>();
    const collaterals: string[] = [];
    for (const aid of ancestorIds) {
      for (const sib of graph.siblingsOf(aid)) {
        if (isAncestor.has(sib) || seen.has(sib) || !vis(sib)) continue;
        seen.add(sib);
        collaterals.push(sib);
      }
    }
    // Pack each "collateral + their children" as a block, stacked downward so
    // no two blocks overlap (each block reserves height = max(SIB_Y, kids·KID_Y)).
    let cursorY = -depth * ROW + SIB_Y;
    collaterals
      .sort((a, b) => graph.seniority(a, b) || graph.get(a).name.localeCompare(graph.get(b).name))
      .forEach((cid) => {
        const kids = graph.childrenOf(cid).filter(vis);
        const blockH = Math.max(SIB_Y, kids.length * KID_Y);
        const top = cursorY;
        const centerY = top + blockH / 2;
        put(cid, stackX, centerY);
        kids.forEach((kid, m) => {
          const ky = kids.length === 1 ? centerY : top + (blockH / kids.length) * (m + 0.5);
          put(kid, stackX + outSign * KID_X, ky);
        });
        cursorY = top + blockH + BLOCK_GAP;
      });
  };

  // Direct ancestors grouped by (side, depth).
  const bands = new Map<string, { ids: string[]; side: "paternal" | "maternal"; depth: number }>();
  for (const [id, hit] of graph.ancestors(egoId)) {
    if (!vis(id)) continue;
    const sd = hit.path[0] === "father" ? "paternal" : "maternal";
    const key = `${sd}|${hit.depth}`;
    const band = bands.get(key);
    if (band) band.ids.push(id);
    else bands.set(key, { ids: [id], side: sd, depth: hit.depth });
  }

  if (split) {
    for (const { ids, side: sd, depth } of bands.values()) {
      const sign = sd === "paternal" ? -1 : 1;
      const trunkX = sign * FORK;
      ids.forEach((id, i) => put(id, trunkX + (i - (ids.length - 1) / 2) * COUPLE, -depth * ROW));
      // Each deeper generation's collaterals get their own lane BEYOND the
      // previous lane's children, so lanes never overlap.
      placeCollaterals(ids, depth, sign * (FORK + SIB_X + (depth - 1) * (SIB_X + KID_X)), sign);
    }
  } else {
    // Single column: cluster the trunk near centre per depth; collaterals to the right.
    const byDepth = new Map<number, string[]>();
    for (const { ids, side: sd, depth } of bands.values()) {
      const arr = byDepth.get(depth) ?? [];
      // keep paternal left-of-centre, maternal right-of-centre within the cluster
      arr.push(...ids.map((id) => `${sd === "paternal" ? "0" : "1"}:${id}`));
      byDepth.set(depth, arr);
    }
    for (const [depth, tagged] of byDepth) {
      const ordered = tagged.sort().map((t) => t.split(":")[1]);
      ordered.forEach((id, i) => put(id, (i - (ordered.length - 1) / 2) * COUPLE, -depth * ROW));
      placeCollaterals(ordered, depth, FORK + SIB_X + (depth - 1) * (SIB_X + KID_X), 1);
    }
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));
  return { nodes, byId, rings: [] };
}
