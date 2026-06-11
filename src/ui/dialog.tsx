import { useEffect, useState } from "react";
import { create } from "zustand";

type Base = { title: string; message?: string; confirmLabel?: string };
type PromptReq = Base & { kind: "prompt"; placeholder?: string; defaultValue?: string };
type ConfirmReq = Base & { kind: "confirm"; danger?: boolean };
type Active = (PromptReq | ConfirmReq) & { resolve: (v: string | boolean | null) => void };

const useDialog = create<{ active: Active | null; settle: (v: string | boolean | null) => void; _set: (a: Active) => void }>(
  (set, get) => ({
    active: null,
    settle: (v) => {
      const a = get().active;
      set({ active: null });
      a?.resolve(v);
    },
    _set: (a) => set({ active: a }),
  }),
);

/** In-app replacement for window.prompt — resolves to the string, or null if cancelled. */
export function promptUser(o: Omit<PromptReq, "kind">): Promise<string | null> {
  return new Promise((resolve) =>
    useDialog.getState()._set({ kind: "prompt", ...o, resolve: (v) => resolve(v as string | null) }),
  );
}

/** In-app replacement for window.confirm — resolves to true/false. */
export function confirmUser(o: Omit<ConfirmReq, "kind">): Promise<boolean> {
  return new Promise((resolve) =>
    useDialog.getState()._set({ kind: "confirm", ...o, resolve: (v) => resolve(Boolean(v)) }),
  );
}

/** Single host, mounted once in App. Renders the active prompt/confirm dialog. */
export function DialogHost() {
  const active = useDialog((s) => s.active);
  const settle = useDialog((s) => s.settle);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (active?.kind === "prompt") setValue(active.defaultValue ?? "");
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") settle(active.kind === "prompt" ? null : false);
      if (e.key === "Enter" && active.kind === "confirm") settle(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, settle]);

  if (!active) return null;
  const isPrompt = active.kind === "prompt";
  const danger = active.kind === "confirm" && active.danger;
  const cancelValue = isPrompt ? null : false;
  const submit = () => settle(isPrompt ? (value.trim() ? value : null) : true);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "rgba(42,33,26,0.34)", backdropFilter: "blur(2px)" }}
      onClick={() => settle(cancelValue)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[380px] rounded-2xl border border-line p-6"
        style={{ background: "var(--color-surface)", boxShadow: "0 24px 60px -28px rgba(42,33,26,0.5)" }}
      >
        <div className="font-display text-xl text-ink">{active.title}</div>
        {active.message && <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">{active.message}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {isPrompt && (
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={active.placeholder}
              className="mt-3 w-full rounded-lg border border-line px-3 py-2.5 text-base text-ink outline-none"
              style={{ background: "var(--color-parchment)" }}
            />
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => settle(cancelValue)}
              className="rounded-full px-4 py-2.5 text-sm font-semibold text-ink-soft"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPrompt && !value.trim()}
              className="rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-40"
              style={{ background: danger ? "var(--color-vermilion-deep)" : "var(--color-vermilion)", color: "#fbf6ea" }}
            >
              {active.confirmLabel ?? (isPrompt ? "OK" : "Confirm")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
