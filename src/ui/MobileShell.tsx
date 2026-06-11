import { useMemo, useRef, useState } from "react";
import { useStore } from "../app/store";
import { clearFamily, exportFamily, importFamily, importFamilyFromUrl } from "../app/persistence";
import { seedFamily } from "../data/seed";
import { GEN_COLORS } from "../viz/palette";
import { promptUser, confirmUser } from "./dialog";

/**
 * Mobile-only chrome (rendered below the `sm` breakpoint). The desktop chrome
 * components are untouched — App hides them on small screens and shows this
 * instead. Everything here is sized for touch (≥44px targets).
 */
export function MobileShell() {
  const [open, setOpen] = useState(false);
  const ego = useStore((s) => s.graph.get(s.egoId));

  return (
    <div className="sm:hidden">
      {/* top bar */}
      <div
        className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between border-b border-line px-4 py-2.5"
        style={{ background: "rgba(246,239,226,0.92)", backdropFilter: "blur(8px)" }}
      >
        <div className="min-w-0">
          <div className="truncate font-tamil text-base leading-none text-ink">யார் இந்த மாமா?</div>
          <div className="truncate text-[11px] text-ink-soft">
            Centred on <span className="font-semibold text-vermilion">{ego.name}</span>
          </div>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="ml-3 shrink-0 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink"
        >
          ☰ Menu
        </button>
      </div>

      {/* hint */}
      <div className="pointer-events-none absolute bottom-3 left-0 right-0 z-[5] text-center text-[11px] text-ink-faint">
        pinch to zoom · drag to pan · tap a face
      </div>

      {/* drawer */}
      <div
        className="thin-scroll absolute inset-0 z-50 flex flex-col overflow-y-auto p-5"
        style={{
          background: "rgba(246,239,226,0.98)",
          backdropFilter: "blur(10px)",
          transform: open ? "translateY(0)" : "translateY(-110%)",
          transition: "transform 0.4s cubic-bezier(0.22,1,0.36,1)",
        }}
      >
        <div className="flex items-center justify-between">
          <span className="font-display text-xl text-ink">Controls</span>
          <button
            onClick={() => setOpen(false)}
            className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-soft"
          >
            Done
          </button>
        </div>

        <MobileSearch onPick={() => setOpen(false)} />
        <Toggles />
        <DataActions onAction={() => setOpen(false)} />
        <Legend />
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-[11px] uppercase tracking-[0.16em] text-ink-soft">{label}</div>
      {children}
    </div>
  );
}

function Seg({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="flex rounded-full border border-line p-0.5" style={{ background: "rgba(251,246,234,0.85)" }}>
      {options.map(([val, lbl]) => {
        const active = value === val;
        return (
          <button
            key={val}
            onClick={() => onChange(val)}
            className="flex-1 rounded-full py-2.5 text-sm font-semibold"
            style={{
              background: active ? "var(--color-ink)" : "transparent",
              color: active ? "var(--color-parchment)" : "var(--color-ink-soft)",
            }}
          >
            {lbl}
          </button>
        );
      })}
    </div>
  );
}

function Toggles() {
  const s = useStore();
  return (
    <>
      <Row label="View">
        <Seg
          value={s.view}
          options={[["radial", "Radial"], ["tree", "Tree"], ["spineSplit", "Split"]]}
          onChange={(v) => s.setView(v as "radial" | "tree" | "spineSplit")}
        />
      </Row>
      <Row label="Links">
        <Seg value={s.links ? "on" : "off"} options={[["on", "Show"], ["off", "Hide"]]} onChange={(v) => s.setLinks(v === "on")} />
      </Row>
      <Row label="Show">
        <Seg value={s.density} options={[["all", "Everyone"], ["focus", "Focus"]]} onChange={(v) => s.setDensity(v as "all" | "focus")} />
      </Row>
      <Row label="Dialect">
        <Seg value={s.dialect} options={[["brahmin", "Default"], ["common", "Common"]]} onChange={(v) => s.setDialect(v as "brahmin" | "common")} />
      </Row>
      <Row label="Label">
        <Seg value={s.precise ? "precise" : "plain"} options={[["plain", "Plain"], ["precise", "Precise"]]} onChange={(v) => s.setPrecise(v === "precise")} />
      </Row>
    </>
  );
}

function MobileSearch({ onPick }: { onPick: () => void }) {
  const persons = useStore((s) => s.graph.data.persons);
  const setSelected = useStore((s) => s.setSelected);
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? persons.filter((p) => p.name.toLowerCase().includes(t)).slice(0, 8) : [];
  }, [q, persons]);
  return (
    <Row label="Find a relative">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search a relative…"
        className="w-full rounded-full border border-line px-4 py-3 text-base text-ink outline-none"
        style={{ background: "var(--color-surface)" }}
      />
      {results.length > 0 && (
        <ul className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
          {results.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => {
                  setSelected(p.id);
                  setQ("");
                  onPick();
                }}
                className="w-full px-4 py-3 text-left text-base text-ink"
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Row>
  );
}

function DataActions({ onAction }: { onAction: () => void }) {
  const family = useStore((s) => s.family);
  const setFamily = useStore((s) => s.setFamily);
  const startBlank = useStore((s) => s.startBlank);
  const openEditor = useStore((s) => s.openEditor);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  const Btn = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
    <button
      onClick={onClick}
      className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-soft"
    >
      {children}
    </button>
  );

  return (
    <Row label="Data">
      {error && <div className="mb-2 text-[12px] text-vermilion">{error}</div>}
      <div className="flex flex-wrap gap-2">
        <Btn onClick={() => exportFamily(family)}>Export</Btn>
        <Btn onClick={() => fileRef.current?.click()}>Import</Btn>
        <Btn
          onClick={() => {
            promptUser({
              title: "Import from a link",
              message: "Paste a raw JSON URL or a GitHub gist link.",
              placeholder: "https://…",
              confirmLabel: "Import",
            }).then((url) => {
              if (!url) return;
              setError("");
              importFamilyFromUrl(url).then(setFamily).catch((e) => setError(String(e.message ?? e)));
            });
          }}
        >
          URL
        </Btn>
        <Btn
          onClick={() => {
            promptUser({
              title: "Start a fresh family",
              message: "You'll be the centre — what's your name?",
              placeholder: "Your name",
              confirmLabel: "Start",
            }).then((name) => {
              if (name && name.trim()) {
                openEditor(startBlank(name));
                onAction();
              }
            });
          }}
        >
          Start fresh
        </Btn>
        <Btn
          onClick={() => {
            confirmUser({
              title: "Reset to the sample family?",
              message: "Your current data will be cleared.",
              confirmLabel: "Reset",
              danger: true,
            }).then((ok) => {
              if (ok) {
                clearFamily();
                setFamily(seedFamily);
              }
            });
          }}
        >
          Sample
        </Btn>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setError("");
          importFamily(f).then(setFamily).catch((err) => setError(String(err.message ?? err)));
          e.target.value = "";
        }}
      />
    </Row>
  );
}

const LEGEND: [number, string][] = [
  [0, "you / your generation"],
  [1, "parents · children"],
  [2, "grandparents"],
  [3, "great-grandparents +"],
];
function Legend() {
  return (
    <Row label="Legend">
      <div className="flex flex-col gap-2">
        {LEGEND.map(([i, label]) => (
          <div key={label} className="flex items-center gap-2.5">
            <span className="inline-block h-3 w-3 rounded-full" style={{ background: GEN_COLORS[i] }} />
            <span className="text-[13px] text-ink-soft">{label}</span>
          </div>
        ))}
      </div>
    </Row>
  );
}
