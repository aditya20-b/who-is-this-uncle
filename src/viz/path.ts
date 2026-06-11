import type { FamilyGraph } from "../domain/family";

/**
 * Shortest kinship path between two people over the undirected family graph
 * (parent-child + spouse edges). Returns the sequence of person ids, or [] if
 * unreachable. Used to trace "how am I related to them" on the canvas.
 */
export function shortestPath(graph: FamilyGraph, from: string, to: string): string[] {
  if (from === to) return [from];
  const prev = new Map<string, string>();
  const seen = new Set<string>([from]);
  const queue: string[] = [from];

  const neighbours = (id: string): string[] => {
    const { fatherId, motherId } = graph.parentsOf(id);
    return [
      ...(fatherId ? [fatherId] : []),
      ...(motherId ? [motherId] : []),
      ...graph.childrenOf(id),
      ...graph.spousesOf(id),
    ];
  };

  while (queue.length) {
    const cur = queue.shift()!;
    for (const nb of neighbours(cur)) {
      if (seen.has(nb)) continue;
      seen.add(nb);
      prev.set(nb, cur);
      if (nb === to) {
        const path = [to];
        let p = to;
        while (p !== from) {
          p = prev.get(p)!;
          path.unshift(p);
        }
        return path;
      }
      queue.push(nb);
    }
  }
  return [];
}
