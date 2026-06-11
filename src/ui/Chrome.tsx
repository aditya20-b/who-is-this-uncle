import { useMemo, useRef, useState } from "react";
import { useStore } from "../app/store";
import { clearFamily, exportFamily, importFamily, importFamilyFromUrl } from "../app/persistence";
import { seedFamily } from "../data/seed";
import { GEN_COLORS } from "../viz/palette";
import { promptUser, confirmUser } from "./dialog";

export function Masthead() {
  const ego = useStore((s) => s.graph.get(s.egoId));
  return (
    <div className="pointer-events-none absolute left-6 top-5 z-10 select-none">
      <h1 className="font-tamil text-2xl leading-none text-ink">
        யார் இந்த மாமா?
      </h1>
      <div className="mt-1 font-display text-sm italic text-ink-soft">
        Who is this uncle?
      </div>
      <div className="mt-3 max-w-[15rem] text-[11px] leading-relaxed text-ink-soft">
        Centred on{" "}
        <span className="font-semibold text-vermilion">
          {ego.name}
        </span>
        . Click anyone to see the tie; double-click to make them the centre.
      </div>
    </div>
  );
}

export function Controls() {
  const dialect = useStore((s) => s.dialect);
  const setDialect = useStore((s) => s.setDialect);
  const precise = useStore((s) => s.precise);
  const setPrecise = useStore((s) => s.setPrecise);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const links = useStore((s) => s.links);
  const setLinks = useStore((s) => s.setLinks);
  const density = useStore((s) => s.density);
  const setDensity = useStore((s) => s.setDensity);
  const selectedId = useStore((s) => s.selectedId);
  const detailOpen = !!selectedId;

  return (
    <div
      className="absolute right-4 top-5 z-30 flex flex-col items-end gap-2.5"
      style={{
        // Vertical, top-right. When the detail panel opens, slide left to sit
        // beside it so the controls stay visible/usable and the panel gets full height.
        transform: detailOpen ? "translateX(-384px)" : "translateX(0)",
        transition: "transform 0.5s cubic-bezier(0.22,1,0.36,1)",
      }}
    >
      <Search />
      <Segmented
        label="View"
        value={view}
        options={[
          ["radial", "Radial"],
          ["tree", "Tree"],
          ["spineSplit", "Split"],
        ]}
        onChange={(v) => setView(v as "radial" | "tree" | "spineSplit" | "spineColumn")}
      />
      <Segmented
        label="Links"
        value={links ? "on" : "off"}
        options={[
          ["on", "Show"],
          ["off", "Hide"],
        ]}
        onChange={(v) => setLinks(v === "on")}
      />
      <Segmented
        label="Show"
        value={density}
        options={[
          ["all", "Everyone"],
          ["focus", "Focus"],
        ]}
        onChange={(v) => setDensity(v as "focus" | "all")}
      />
      <Segmented
        label="Dialect"
        value={dialect}
        options={[
          ["brahmin", "Default"],
          ["common", "Common"],
        ]}
        onChange={(v) => setDialect(v as "brahmin" | "common")}
      />
      <Segmented
        label="Label"
        value={precise ? "precise" : "plain"}
        options={[
          ["plain", "Plain"],
          ["precise", "Precise"],
        ]}
        onChange={(v) => setPrecise(v === "precise")}
      />
    </div>
  );
}

function Segmented(props: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] uppercase tracking-[0.16em] text-ink-soft">
        {props.label}
      </span>
      <div
        className="flex rounded-full border border-line p-0.5"
        style={{ background: "rgba(251,246,234,0.85)" }}
      >
        {props.options.map(([val, lbl]) => {
          const active = props.value === val;
          return (
            <button
              key={val}
              onClick={() => props.onChange(val)}
              className="rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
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
    </div>
  );
}

function Search() {
  const persons = useStore((s) => s.graph.data.persons);
  const setSelected = useStore((s) => s.setSelected);
  const setEgo = useStore((s) => s.setEgo);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    return persons.filter((p) => p.name.toLowerCase().includes(term)).slice(0, 8);
  }, [q, persons]);

  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search a relative…"
        className="w-56 rounded-full border border-line px-4 py-2 text-sm text-ink outline-none"
        style={{
          background: "rgba(251,246,234,0.9)",
        }}
      />
      {open && results.length > 0 && (
        <ul
          className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface"
          style={{ boxShadow: "0 18px 40px -22px rgba(42,33,26,0.5)" }}
        >
          {results.map((p) => (
            <li key={p.id}>
              <button
                onMouseDown={() => {
                  setSelected(p.id);
                  setQ("");
                }}
                onDoubleClick={() => setEgo(p.id)}
                className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-ink hover:bg-[rgba(216,179,90,0.12)]"
              >
                {p.name}
                <span className="text-[10px] uppercase tracking-wider text-ink-soft">
                  select
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DataBar() {
  const family = useStore((s) => s.family);
  const setFamily = useStore((s) => s.setFamily);
  const openEditor = useStore((s) => s.openEditor);
  const startBlank = useStore((s) => s.startBlank);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  return (
    <div className="absolute bottom-5 right-5 z-30 flex items-center gap-2">
      {error && (
        <span className="mr-1 text-[11px] text-vermilion">
          {error}
        </span>
      )}
      <DataButton onClick={() => exportFamily(family)}>Export</DataButton>
      <DataButton onClick={() => fileRef.current?.click()}>Import</DataButton>
      <DataButton
        onClick={() => {
          promptUser({
            title: "Import from a link",
            message: "Paste a raw JSON URL or a GitHub gist link.",
            placeholder: "https://…",
            confirmLabel: "Import",
          }).then((url) => {
            if (!url) return;
            setError("");
            importFamilyFromUrl(url)
              .then(setFamily)
              .catch((err) => setError(String(err.message ?? err)));
          });
        }}
      >
        URL
      </DataButton>
      <DataButton
        onClick={() => {
          promptUser({
            title: "Start a fresh family",
            message: "You'll be the centre — what's your name?",
            placeholder: "Your name",
            confirmLabel: "Start",
          }).then((name) => {
            if (name && name.trim()) openEditor(startBlank(name));
          });
        }}
      >
        Start fresh
      </DataButton>
      <DataButton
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
      </DataButton>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setError("");
          importFamily(f)
            .then(setFamily)
            .catch((err) => setError(String(err.message ?? err)));
          e.target.value = "";
        }}
      />
    </div>
  );
}

function DataButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-full border border-line px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft transition-colors"
      style={{
        background: "rgba(251,246,234,0.85)",
      }}
    >
      {children}
    </button>
  );
}

const LEGEND_LABELS = [
  "you / your generation",
  "parents · children",
  "grandparents",
  "great-grandparents +",
];

export function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-5 left-6 z-10 flex flex-col gap-1.5">
      {LEGEND_LABELS.map((label, i) => (
        <div key={label} className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: GEN_COLORS[i] }} />
          <span className="text-[10px] uppercase tracking-[0.12em] text-ink-soft">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}
