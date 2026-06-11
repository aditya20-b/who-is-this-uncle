import { RadialGraph } from "./viz/RadialGraph";
import { DetailPanel } from "./ui/DetailPanel";
import { EditorPanel } from "./ui/EditorPanel";
import { Masthead, Controls, Legend, DataBar } from "./ui/Chrome";
import { MobileShell } from "./ui/MobileShell";
import { DialogHost } from "./ui/dialog";

export default function App() {
  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <RadialGraph />

      {/* Desktop chrome — hidden below `sm`; these components are never modified. */}
      <div className="hidden sm:contents">
        <Masthead />
        <Controls />
        <Legend />
        <DataBar />
        <div
          className="pointer-events-none absolute bottom-5 left-1/2 z-10 -translate-x-1/2 text-[11px] tracking-[0.12em]"
          style={{ color: "var(--color-ink-faint)" }}
        >
          scroll to zoom · drag to pan · double-click a face to recenter
        </div>
      </div>

      {/* Mobile chrome — only below `sm`. */}
      <MobileShell />

      <DetailPanel />
      <EditorPanel />
      <DialogHost />
    </main>
  );
}
