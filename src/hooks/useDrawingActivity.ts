import { useEffect, useEffectEvent, useState, type RefObject } from "react";

// Hover is transient (CSS). A click or keyboard focus keeps the controls
// available even when the pointer leaves the drawing during an edit.
export function useDrawingActivity(
  drawing: RefObject<HTMLDivElement | null>,
  finish: () => void,
) {
  const [active, setActive] = useState(false);
  const deactivate = useEffectEvent(() => {
    setActive(false);
    finish();
  });

  useEffect(() => {
    if (!active) return;
    const outside = (event: Event) => {
      const frame = drawing.current;
      if (!frame || !(event.target instanceof Node)) return;
      if (
        !frame.contains(event.target) ||
        (event.target instanceof Element &&
          event.target.closest(".drawing-insertion-space"))
      )
        deactivate();
    };
    // Editor controls can prevent a focus change or stop event propagation.
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
    };
  }, [active, drawing]);

  return {
    "data-active": active || undefined,
    onFocus: () => setActive(true),
    onPointerDownCapture: (event: React.PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(".drawing-insertion-space")
      )
        setActive(true);
    },
  };
}
