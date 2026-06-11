import { useEffect, useState } from "react";
import { useStore } from "../app/store";
import { confirmUser } from "./dialog";
import type { Gender, Person } from "../domain/types";

const blank: Person = { id: "", name: "", gender: "M" };
const REL_NOUN: Record<string, string> = {
  father: "father",
  mother: "mother",
  spouse: "spouse",
  child: "child",
  sibling: "sibling",
};

export function EditorPanel() {
  const open = useStore((s) => s.editorOpen);
  const editorId = useStore((s) => s.editorId);
  const pendingRelation = useStore((s) => s.pendingRelation);
  const graph = useStore((s) => s.graph);
  const persons = useStore((s) => s.family.persons);
  const upsertPerson = useStore((s) => s.upsertPerson);
  const addRelative = useStore((s) => s.addRelative);
  const removePerson = useStore((s) => s.removePerson);
  const closeEditor = useStore((s) => s.closeEditor);
  const setSelected = useStore((s) => s.setSelected);
  const rootEgoId = useStore((s) => s.family.rootEgoId);

  const [draft, setDraft] = useState<Person>(blank);

  // Load the person into the form whenever the editor opens / target changes.
  useEffect(() => {
    if (!open) return;
    if (editorId) {
      setDraft({ ...graph.get(editorId) });
    } else {
      const rel = pendingRelation?.relation;
      const gender: Gender = rel === "mother" ? "F" : "M";
      setDraft({ ...blank, gender });
    }
  }, [open, editorId, pendingRelation, graph]);

  const isNew = !editorId;
  // In relation mode the parent/spouse links are auto-wired, so hide those pickers.
  const relationMode = isNew && !!pendingRelation;
  const targetName = pendingRelation ? graph.get(pendingRelation.targetId).name : "";
  const others = persons.filter((p) => p.id !== draft.id);
  const set = (patch: Partial<Person>) => setDraft((d) => ({ ...d, ...patch }));

  const save = () => {
    const name = draft.name.trim();
    if (!name) return;
    if (relationMode && pendingRelation) {
      const newId = addRelative(pendingRelation.relation, pendingRelation.targetId, { ...draft, name });
      setSelected(newId);
    } else {
      const person: Person = { ...draft, name, spouseIds: draft.spouseIds?.filter(Boolean) };
      setSelected(upsertPerson(person)); // store returns the (slug-generated) id
    }
    closeEditor();
  };

  return (
    <aside
      data-open={open}
      className="panel-slide-l thin-scroll pointer-events-none absolute left-0 top-0 z-40 flex h-full w-[360px] max-w-[90vw] flex-col max-sm:bottom-0 max-sm:right-0 max-sm:top-auto max-sm:h-auto max-sm:w-full max-sm:max-w-none"
    >
      <div
        className="thin-scroll pointer-events-auto m-3 flex max-h-[calc(100%-1.5rem)] flex-col gap-4 overflow-y-auto rounded-2xl border border-line p-6 max-sm:m-0 max-sm:max-h-[82vh] max-sm:rounded-b-none"
        style={{
          background: "rgba(251,246,234,0.96)",
          backdropFilter: "blur(10px)",
          boxShadow: "0 24px 60px -28px rgba(42,33,26,0.45)",
        }}
      >
        <div className="flex items-center justify-between">
          <span className="font-display text-xl text-ink">
            {relationMode ? `Add ${targetName}'s ${REL_NOUN[pendingRelation!.relation]}` : isNew ? "Add a relative" : "Edit relative"}
          </span>
          <button
            onClick={closeEditor}
            className="text-xs uppercase tracking-[0.18em] text-ink-soft"
          >
            close ✕
          </button>
        </div>

        <PhotoField value={draft.photoUrl} onChange={(url) => set({ photoUrl: url })} name={draft.name} />

        <Field label="Name">
          <input
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Full name"
            className={`w-full rounded-lg border px-3 py-2 text-sm outline-none ${fieldClass}`}
          />
        </Field>

        <Field label="Gender">
          <div className="flex gap-2">
            {(["M", "F"] as Gender[]).map((g) => (
              <button
                key={g}
                onClick={() => set({ gender: g })}
                className="flex-1 rounded-lg border border-line py-2 text-sm font-semibold"
                style={{
                  background: draft.gender === g ? "var(--color-ink)" : "transparent",
                  color: draft.gender === g ? "var(--color-parchment)" : "var(--color-ink-soft)",
                }}
              >
                {g === "M" ? "Male" : "Female"}
              </button>
            ))}
          </div>
        </Field>

        {relationMode ? (
          <p className="text-[12px] leading-relaxed text-ink-soft">
            Will be linked automatically as {targetName}'s {REL_NOUN[pendingRelation!.relation]}. Just add their
            name and details.
          </p>
        ) : (
          <>
            <PersonSelect label="Father" value={draft.fatherId} options={others.filter((p) => p.gender === "M")} onChange={(id) => set({ fatherId: id })} />
            <PersonSelect label="Mother" value={draft.motherId} options={others.filter((p) => p.gender === "F")} onChange={(id) => set({ motherId: id })} />
            <PersonSelect
              label="Spouse"
              value={draft.spouseIds?.[0]}
              options={others}
              onChange={(id) => set({ spouseIds: id ? [id] : [] })}
            />
          </>
        )}

        <div className="flex gap-3">
          <Field label="Birth order">
            <input
              type="number"
              min={1}
              value={draft.birthOrder ?? ""}
              onChange={(e) => set({ birthOrder: e.target.value ? Number(e.target.value) : undefined })}
              placeholder="1 = eldest"
              className={`w-full rounded-lg border px-3 py-2 text-sm outline-none ${fieldClass}`}
            />
          </Field>
          <Field label="Birth year">
            <input
              type="number"
              value={draft.birthYear ?? ""}
              onChange={(e) => set({ birthYear: e.target.value ? Number(e.target.value) : undefined })}
              placeholder="e.g. 1976"
              className={`w-full rounded-lg border px-3 py-2 text-sm outline-none ${fieldClass}`}
            />
          </Field>
        </div>

        <button
          onClick={save}
          disabled={!draft.name.trim()}
          className="mt-1 rounded-full bg-vermilion px-5 py-2.5 text-sm font-semibold transition-transform enabled:hover:scale-[1.02] disabled:opacity-40"
          style={{ color: "#fbf6ea" }}
        >
          {isNew ? "Add to family" : "Save changes"}
        </button>

        {!isNew && draft.id !== rootEgoId && (
          <button
            onClick={() => {
              confirmUser({
                title: `Remove ${draft.name}?`,
                message: "They'll be removed from the family. This can't be undone.",
                confirmLabel: "Remove",
                danger: true,
              }).then((ok) => {
                if (ok) {
                  removePerson(draft.id);
                  closeEditor();
                }
              });
            }}
            className="text-xs uppercase tracking-[0.16em] text-vermilion"
          >
            remove from family
          </button>
        )}
      </div>
    </aside>
  );
}

const fieldClass = "border-line bg-surface text-ink";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-1 flex-col gap-1.5">
      <span className="text-[11px] uppercase tracking-[0.16em] text-ink-soft">
        {label}
      </span>
      {children}
    </label>
  );
}

function PersonSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value?: string;
  options: Person[];
  onChange: (id: string | undefined) => void;
}) {
  return (
    <Field label={label}>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={`w-full rounded-lg border px-3 py-2 text-sm outline-none ${fieldClass}`}
      >
        <option value="">— none —</option>
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function PhotoField({ value, onChange, name }: { value?: string; onChange: (url: string | undefined) => void; name: string }) {
  return (
    <div className="flex items-center gap-4">
      <div
        className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-brass-soft bg-surface"
      >
        {value ? (
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="font-display text-2xl text-ink-soft">
            {(name.trim()[0] ?? "?").toUpperCase()}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={`cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${fieldClass}`}>
          Upload photo
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => onChange(reader.result as string);
              reader.readAsDataURL(f);
            }}
          />
        </label>
        {value && (
          <button onClick={() => onChange(undefined)} className="text-[11px] uppercase tracking-[0.12em] text-vermilion">
            remove
          </button>
        )}
      </div>
    </div>
  );
}
