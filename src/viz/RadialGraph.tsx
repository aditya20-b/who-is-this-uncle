import { useEffect, useMemo, useRef } from "react";
import * as d3 from "d3";
import { useStore } from "../app/store";
import {
  computeLayout,
  computeTreeLayout,
  computeSpineLayout,
  familyLinks,
  visibleSet,
  type LayoutNode,
} from "./layout";
import { shortestPath } from "./path";
import { GEN_COLORS } from "./palette";

const genColor = (level: number) => GEN_COLORS[Math.min(level, GEN_COLORS.length - 1)];

const RING_LABEL: Record<number, string> = {
  1: "parents · children",
  2: "grandparents",
  3: "great-grandparents",
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function RadialGraph() {
  const graph = useStore((s) => s.graph);
  const engine = useStore((s) => s.engine);
  const egoId = useStore((s) => s.egoId);
  const dialect = useStore((s) => s.dialect);
  const precise = useStore((s) => s.precise);
  const selectedId = useStore((s) => s.selectedId);
  const hoverId = useStore((s) => s.hoverId);
  const view = useStore((s) => s.view);
  const showLinks = useStore((s) => s.links);
  const density = useStore((s) => s.density);
  const setEgo = useStore((s) => s.setEgo);
  const setSelected = useStore((s) => s.setSelected);
  const setHover = useStore((s) => s.setHover);

  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);

  // In Focus mode, also reveal the chain to the selected person so the path
  // never references hidden nodes (otherwise connections look broken).
  const focusSel = density === "focus" ? selectedId : null;
  const layout = useMemo(
    () => {
      const include = visibleSet(graph, engine, egoId, density);
      if (include && selectedId) {
        for (const id of shortestPath(graph, egoId, selectedId)) include.add(id);
      }
      if (view === "tree") return computeTreeLayout(graph, engine, egoId, include);
      if (view === "spineSplit") return computeSpineLayout(graph, engine, egoId, true, include);
      if (view === "spineColumn") return computeSpineLayout(graph, engine, egoId, false, include);
      return computeLayout(graph, engine, egoId, include);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [graph, engine, egoId, dialect, view, density, focusSel],
  );

  const links = useMemo(() => familyLinks(graph, layout.byId), [graph, layout]);

  const path = useMemo(
    () => (selectedId ? shortestPath(graph, egoId, selectedId) : []),
    [graph, egoId, selectedId],
  );
  const pathSet = useMemo(() => new Set(path), [path]);
  const onPathEdge = (a: string, b: string) => {
    const i = path.indexOf(a);
    return i !== -1 && (path[i - 1] === b || path[i + 1] === b);
  };

  // Couple highlight: at a junction where the path comes UP into a shared parent
  // P and goes back DOWN into another of P's children, also light up P's
  // CO-PARENT (the spouse who is ALSO a parent of both children) — so routing
  // through grandparents to a cousin lights both grandparents, but routing
  // straight to a grandparent (or through a half-sibling) does not.
  const couple = useMemo(() => {
    const nodes = new Set<string>();
    const edges = new Set<string>();
    for (let i = 1; i < path.length - 1; i++) {
      const a = path[i - 1];
      const p = path[i];
      const b = path[i + 1];
      const pa = graph.parentsOf(a);
      const pb = graph.parentsOf(b);
      if (!(pa.fatherId === p || pa.motherId === p)) continue; // a must be P's child
      if (!(pb.fatherId === p || pb.motherId === p)) continue; // b must be P's child
      for (const coParent of [pa.fatherId, pa.motherId]) {
        if (!coParent || coParent === p) continue;
        if (pb.fatherId === coParent || pb.motherId === coParent) {
          nodes.add(coParent);
          edges.add(`${coParent}|${a}`);
          edges.add(`${coParent}|${b}`);
        }
      }
    }
    return { nodes, edges };
  }, [graph, path]);

  const linkPath = (fx: number, fy: number, tx: number, ty: number) => {
    if (view === "tree") {
      const my = (fy + ty) / 2;
      return `M${fx},${fy} C${fx},${my} ${tx},${my} ${tx},${ty}`;
    }
    if (view === "spineSplit" || view === "spineColumn") {
      return `M${fx},${fy} L${tx},${ty}`; // clean straight ties between family members
    }
    // radial: bow the link gently toward the centre
    return `M${fx},${fy} Q${(fx + tx) * 0.32},${(fy + ty) * 0.32} ${tx},${ty}`;
  };

  // Content half-extents (+ padding) so we can fit any layout — radial bloom or
  // a wide tree — to the viewport in both axes.
  const ext = useMemo(
    () => ({
      hx: Math.max(240, ...layout.nodes.map((n) => Math.abs(n.x))) + 110,
      hy: Math.max(200, ...layout.nodes.map((n) => Math.abs(n.y))) + 90,
    }),
    [layout],
  );

  // Pan / zoom with auto-fit to the live viewport (and refit on resize / recenter).
  useEffect(() => {
    const svgEl = svgRef.current!;
    const svg = d3.select(svgEl);
    const g = d3.select(gRef.current!);
    const zoomB = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 2.6])
      .on("zoom", (e) => g.attr("transform", e.transform.toString()));
    svg.call(zoomB);
    svg.on("dblclick.zoom", null); // reserve double-click for "recenter on person"

    const fit = () => {
      const { width, height } = svgEl.getBoundingClientRect();
      if (!width || !height) return;
      // On phones (<640px) fit tighter so node labels are legible — the user
      // pans to explore. Desktop framing (>=640px) is unchanged.
      const small = width < 640;
      const factor = small ? 0.92 : 0.46;
      const minScale = small ? 0.42 : 0.18;
      const maxScale = small ? 2.6 : 1.25;
      const scale = Math.max(
        minScale,
        Math.min(maxScale, Math.min((width * factor) / ext.hx, (height * factor) / ext.hy)),
      );
      svg
        .transition()
        .duration(450)
        .call(zoomB.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(scale));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(svgEl);
    return () => {
      ro.disconnect();
      svg.on(".zoom", null);
    };
  }, [ext]);

  const pathPoints = path
    .map((id) => layout.byId.get(id))
    .filter((n): n is LayoutNode => !!n)
    .map((n) => `${n.x},${n.y}`);
  const pathD = pathPoints.length ? `M${pathPoints.join("L")}` : "";
  const pathLen = (() => {
    let len = 0;
    const ns = path.map((id) => layout.byId.get(id)).filter((n): n is LayoutNode => !!n);
    for (let i = 1; i < ns.length; i++) len += Math.hypot(ns[i].x - ns[i - 1].x, ns[i].y - ns[i - 1].y);
    return Math.max(len, 1);
  })();

  return (
    <svg ref={svgRef} className="h-full w-full" style={{ touchAction: "none", position: "relative", zIndex: 1 }}>
      <defs>
        <radialGradient id="ego-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(216,179,90,0.45)" />
          <stop offset="55%" stopColor="rgba(178,58,35,0.12)" />
          <stop offset="100%" stopColor="rgba(178,58,35,0)" />
        </radialGradient>
      </defs>
      <g ref={gRef}>
        {/* concentric generation guide rings */}
        {layout.rings.map((ring) => (
          <g key={ring.level}>
            <circle
              cx={0}
              cy={0}
              r={ring.r}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth={1}
              strokeDasharray="2 7"
              opacity={0.8}
            />
            {RING_LABEL[ring.level] && (
              <text className="ring-label" x={0} y={-ring.r - 8} textAnchor="middle" fontSize={10}>
                {RING_LABEL[ring.level]}
              </text>
            )}
          </g>
        ))}

        {/* ego halo */}
        <circle cx={0} cy={0} r={120} fill="url(#ego-glow)" />

        {/* parent → child connection lines */}
        {showLinks &&
          links.map((l, i) => {
            const on = selectedId
              ? onPathEdge(l.from.id, l.to.id) || couple.edges.has(`${l.from.id}|${l.to.id}`)
              : false;
            const dim = !!selectedId && !on;
            return (
              <path
                key={i}
                d={linkPath(l.from.x, l.from.y, l.to.x, l.to.y)}
                fill="none"
                stroke={on ? "var(--color-vermilion)" : view === "tree" ? "var(--color-ink-faint)" : "var(--color-line)"}
                strokeWidth={on ? 2.5 : view === "tree" ? 1.5 : 1.25}
                opacity={dim ? 0.12 : on ? 1 : view === "tree" ? 0.7 : 0.5}
                style={{ transition: "opacity 0.4s" }}
              />
            );
          })}

        {/* straight relationship path trace (only when links are hidden) */}
        {pathD && !showLinks && (
          <path
            d={pathD}
            fill="none"
            stroke="var(--color-vermilion)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              ["--len" as string]: pathLen,
              strokeDasharray: pathLen,
              animation: "draw-path 0.7s ease forwards",
              filter: "drop-shadow(0 1px 2px rgba(178,58,35,0.35))",
            }}
          />
        )}

        {/* nodes */}
        {layout.nodes.map((n, i) => {
          const dimmed = selectedId
            ? !pathSet.has(n.id) && !couple.nodes.has(n.id) && n.id !== egoId
            : false;
          const isSelected = n.id === selectedId;
          const isHover = n.id === hoverId;
          return (
            <Node
              key={n.id}
              n={n}
              index={i}
              dimmed={dimmed}
              selected={isSelected}
              hover={isHover}
              precise={precise}
              onCenter={() => setEgo(n.id)}
              onSelect={() => setSelected(n.id === selectedId ? null : n.id)}
              onHover={(h) => setHover(h ? n.id : null)}
            />
          );
        })}
      </g>
    </svg>
  );
}

function Node(props: {
  n: LayoutNode;
  index: number;
  dimmed: boolean;
  selected: boolean;
  hover: boolean;
  precise: boolean;
  onCenter: () => void;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const { n, index, dimmed, selected, hover, precise, onCenter, onSelect, onHover } = props;
  const color = genColor(n.level);
  const R = n.isEgo ? 44 : 28;
  const person = n.rel; // KinResult from ego to this node
  const photo = useStore((s) => s.graph.get(n.id).photoUrl);

  const englishLabel = n.isEgo
    ? "You · the centre"
    : precise
      ? person.english.precise
      : person.english.generic;

  return (
    <g
      style={{
        // Position via CSS transform (NOT the SVG attribute) so the re-root
        // glide transition applies and object constancy works.
        transform: `translate(${n.x}px, ${n.y}px)`,
        transition: "transform 0.75s cubic-bezier(0.22,1,0.36,1), opacity 0.4s",
        opacity: dimmed ? 0.28 : 1,
        cursor: "pointer",
      }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onClick={onSelect}
      onDoubleClick={onCenter}
    >
      {/* entrance (opacity + subtle scale, about the node centre at 0,0) */}
      <g style={{ animation: "node-in 0.5s ease both", animationDelay: `${Math.min(index * 14, 420)}ms` }}>
      {/* hover/selection lift */}
      <g
        style={{
          transition: "transform 0.25s ease",
          transform: hover || selected ? "scale(1.08)" : "scale(1)",
        }}
      >
        {n.isEgo && (
          <circle
            r={R + 14}
            fill="none"
            stroke="var(--color-brass-soft)"
            strokeWidth={1.5}
            strokeDasharray="1 6"
            style={{ transformOrigin: "center", animation: "ego-halo 40s linear infinite" }}
          />
        )}
        <circle
          r={R}
          fill="#fbf6ea"
          stroke={selected ? "var(--color-vermilion)" : color}
          strokeWidth={n.isEgo ? 3 : selected ? 3 : 2}
        />
        {photo ? (
          <>
            <clipPath id={`clip-${n.id}`}>
              <circle r={R - 3} />
            </clipPath>
            <image
              href={photo}
              x={-(R - 3)}
              y={-(R - 3)}
              width={(R - 3) * 2}
              height={(R - 3) * 2}
              clipPath={`url(#clip-${n.id})`}
              preserveAspectRatio="xMidYMid slice"
            />
          </>
        ) : (
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-display)"
            fontSize={n.isEgo ? 26 : 17}
            fontWeight={500}
            fill={color}
          >
            {initials(n.name)}
          </text>
        )}
      </g>

      {/* labels */}
      <g style={{ transition: "opacity 0.3s" }}>
        <text
          textAnchor="middle"
          y={R + 17}
          fontFamily="var(--font-display)"
          fontSize={n.isEgo ? 16 : 13}
          fontWeight={500}
          fill="var(--color-ink)"
        >
          {n.name}
        </text>
        {!n.isEgo && (
          <>
            <text
              textAnchor="middle"
              y={R + 33}
              fontFamily="var(--font-tamil)"
              fontSize={13}
              fontWeight={500}
              fill={color}
            >
              {person.tamil.script}
              <tspan
                fontFamily="var(--font-sans)"
                fontSize={10}
                fill="var(--color-ink-soft)"
              >
                {"  "}
                {person.tamil.roman}
              </tspan>
            </text>
            <text
              textAnchor="middle"
              y={R + 47}
              fontFamily="var(--font-sans)"
              fontSize={9.5}
              letterSpacing="0.06em"
              fill="var(--color-ink-soft)"
              style={{ textTransform: "uppercase" }}
            >
              {englishLabel}
            </text>
          </>
        )}
        {n.isEgo && (
          <text
            textAnchor="middle"
            y={R + 33}
            fontFamily="var(--font-sans)"
            fontSize={10}
            letterSpacing="0.16em"
            fill="var(--color-vermilion)"
            style={{ textTransform: "uppercase" }}
          >
            You · the centre
          </text>
        )}
      </g>
      </g>
    </g>
  );
}
