import { useStore } from "../app/store";
import { shortestPath } from "../viz/path";

export function DetailPanel() {
  const graph = useStore((s) => s.graph);
  const engine = useStore((s) => s.engine);
  const egoId = useStore((s) => s.egoId);
  const selectedId = useStore((s) => s.selectedId);
  const setEgo = useStore((s) => s.setEgo);
  const setSelected = useStore((s) => s.setSelected);
  const openEditor = useStore((s) => s.openEditor);
  const openAddRelative = useStore((s) => s.openAddRelative);
  useStore((s) => s.dialect); // re-render on dialect change

  const open = !!selectedId;
  const isEgo = !!selectedId && selectedId === egoId;
  const person = open ? graph.get(selectedId!) : null;
  const ego = graph.get(egoId);
  const rel = open && !isEgo ? engine.relationship(egoId, selectedId!) : null;
  const path = open && !isEgo ? shortestPath(graph, egoId, selectedId!) : [];

  return (
    <aside
      data-open={open}
      className="panel-slide-r thin-scroll pointer-events-none absolute right-0 top-0 z-20 flex h-full w-[360px] max-w-[88vw] flex-col max-sm:bottom-0 max-sm:left-0 max-sm:top-auto max-sm:h-auto max-sm:w-full max-sm:max-w-none"
    >
      <div
        className="pointer-events-auto mb-[68px] mr-3 mt-4 flex max-h-[calc(100%-88px)] flex-col overflow-y-auto rounded-2xl border border-line p-6 max-sm:m-0 max-sm:max-h-[82vh] max-sm:rounded-b-none"
        style={{
          background: "rgba(251,246,234,0.92)",
          backdropFilter: "blur(10px)",
          boxShadow: "0 24px 60px -28px rgba(42,33,26,0.45)",
        }}
      >
        {person && (
          <>
            <button
              onClick={() => setSelected(null)}
              className="self-end text-xs uppercase tracking-[0.18em] text-ink-soft"
            >
              close ✕
            </button>

            <div className="mt-1 font-display text-2xl text-ink">
              {person.name}
            </div>
            <div
              className={`mb-5 text-[11px] uppercase tracking-[0.2em] ${isEgo ? "text-vermilion" : "text-ink-soft"}`}
            >
              {isEgo ? "You · the centre" : `as seen by ${ego.name}`}
            </div>

            {!isEgo && rel && (
              <>
            {/* the term, large */}
            <div
              className="rounded-xl border border-line px-5 py-4"
              style={{ background: "rgba(216,179,90,0.08)" }}
            >
              <div className="font-tamil text-3xl leading-tight text-vermilion-deep">
                {rel.tamil.script}
              </div>
              <div className="mt-1 text-sm text-ink-soft">
                {rel.tamil.roman}
              </div>
              <div className="mt-3 font-display text-lg text-ink">
                {rel.english.generic}
              </div>
              <div className="mt-0.5 text-[13px] leading-snug text-ink-soft">
                {rel.english.precise}
              </div>
            </div>

            <Row label="Western term" value={rel.western} />
            <Row label="Generations apart" value={signed(rel.generation)} />
            {CAT_LABEL[rel.category] && (
              <div
                className="mt-3 inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-vermilion-deep"
                style={{ background: "rgba(178,58,35,0.1)" }}
              >
                ◈ {CAT_LABEL[rel.category]}
              </div>
            )}
            {rel.confidence !== "high" && (
              <div className="mt-2 text-[11px] text-ink-soft">
                confidence: {rel.confidence}
              </div>
            )}

            {/* alternates */}
            {rel.alternates && rel.alternates.length > 0 && (
              <div className="mt-5">
                <div className="text-[11px] uppercase tracking-[0.2em] text-ink-soft">
                  also related as
                </div>
                <ul className="mt-2 space-y-1.5">
                  {rel.alternates.map((a, i) => (
                    <li key={i} className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="font-tamil text-vermilion-deep">
                        {a.tamil.script} <span className="font-sans text-[11px] text-ink-soft">{a.tamil.roman}</span>
                      </span>
                      <span className="text-right text-ink-soft">{a.english.precise}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* path */}
            {path.length > 2 && (
              <div className="mt-5">
                <div className="text-[11px] uppercase tracking-[0.2em] text-ink-soft">
                  path
                </div>
                <div className="mt-2 text-[13px] leading-relaxed text-ink">
                  {path.map((id, i) => (
                    <span key={id}>
                      {i > 0 && <span className="text-brass"> › </span>}
                      {graph.get(id).name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={() => setEgo(selectedId!)}
              className="mt-6 rounded-full bg-vermilion px-5 py-2.5 font-sans text-sm font-semibold transition-transform hover:scale-[1.02]"
              style={{ color: "#fbf6ea" }}
            >
              See the family from {person.name}'s view →
            </button>
              </>
            )}

            <div className="mt-5">
              <div className="text-[11px] uppercase tracking-[0.2em] text-ink-soft">
                add a relative of {person.name}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(["father", "mother", "spouse", "child", "sibling"] as const)
                  .filter((rel) => {
                    // single-cardinality + don't create orphans
                    if (rel === "father") return !person.fatherId;
                    if (rel === "mother") return !person.motherId;
                    if (rel === "spouse") return graph.spousesOf(person.id).length === 0;
                    if (rel === "sibling") return !!(person.fatherId || person.motherId);
                    return true; // child: any number
                  })
                  .map((rel) => (
                    <button
                      key={rel}
                      onClick={() => openAddRelative(selectedId!, rel)}
                      className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-semibold capitalize text-ink-soft transition-transform hover:scale-[1.03]"
                    >
                      + {rel}
                    </button>
                  ))}
              </div>
            </div>

            <button
              onClick={() => openEditor(selectedId)}
              className="mt-4 text-xs uppercase tracking-[0.16em] text-ink-soft"
            >
              edit {person.name}
            </button>
          </>
        )}
      </div>
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3 flex items-baseline justify-between border-b border-line pb-2">
      <span className="text-[11px] uppercase tracking-[0.16em] text-ink-soft">
        {label}
      </span>
      <span className="text-[13px] text-ink">
        {value}
      </span>
    </div>
  );
}

const signed = (n: number) => (n === 0 ? "same generation" : n > 0 ? `+${n} (elder)` : `${n} (younger)`);

// Friendly label for the kin category (reuses the old "marriageable" pill).
const CAT_LABEL: Record<string, string> = {
  lineal: "Direct line",
  parallel: "Parallel kin",
  cross: "Cross kin",
  affine: "By marriage",
  spouse: "Spouse",
};
