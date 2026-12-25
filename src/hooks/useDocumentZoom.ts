import { useEffect } from "react";
import { clampZoom } from "../core/preferences";
import type { ProjectSessionState } from "./useProjectSession";
export function useDocumentZoom(
  main: React.RefObject<HTMLElement | null>,
  scroll: React.RefObject<HTMLDivElement | null>,
  prefs: ProjectSessionState["prefs"],
  setPreferences: ProjectSessionState["setPreferences"],
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const before = prefs.current.zoom,
        next = clampZoom(before * Math.exp(-e.deltaY * 0.0015));
      if (before === next) return;
      const sc = scroll.current,
        rect = sc?.getBoundingClientRect(),
        anchorY = rect ? e.clientY - rect.top : 0,
        top = sc?.scrollTop ?? 0;
      setPreferences((p) => ({ ...p, zoom: next }));
      requestAnimationFrame(() => {
        if (sc) sc.scrollTop = ((top + anchorY) * next) / before - anchorY;
      });
    };
    const el = main.current;
    el?.addEventListener("wheel", wheel, { passive: false });
    return () => el?.removeEventListener("wheel", wheel);
  }, [enabled, main, scroll, prefs, setPreferences]);
}
