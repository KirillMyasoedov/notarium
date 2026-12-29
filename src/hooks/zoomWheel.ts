// A non-passive wheel listener makes the scrolling thread wait for JavaScript.
// Listen only during a zoom chord. A magnified canvas also needs plain wheel
// events locally for panning until it reaches its scroll limit.
type WheelHandler = (event: WheelEvent) => void;

const targets = new Map<HTMLElement, WheelHandler>();
let armed = false;

function setArmed(next: boolean) {
  if (next === armed) return;
  armed = next;
  for (const [element, handler] of targets) {
    if (armed) element.addEventListener("wheel", handler, { passive: false });
    else element.removeEventListener("wheel", handler);
  }
}

function modifiers(event: KeyboardEvent | PointerEvent) {
  setArmed(event.ctrlKey || event.metaKey);
}

function reset() {
  setArmed(false);
}

export function listenForZoom(
  element: HTMLElement,
  handler: WheelHandler,
  panEnabled = false,
) {
  if (panEnabled) {
    element.addEventListener("wheel", handler, { passive: false });
    return () => element.removeEventListener("wheel", handler);
  }

  if (!targets.size) {
    window.addEventListener("keydown", modifiers, true);
    window.addEventListener("keyup", modifiers, true);
    // The modifier may already be held when entering the application.
    window.addEventListener("pointerover", modifiers, true);
    window.addEventListener("blur", reset);
  }
  targets.set(element, handler);
  if (armed) element.addEventListener("wheel", handler, { passive: false });

  return () => {
    element.removeEventListener("wheel", handler);
    targets.delete(element);
    if (!targets.size) {
      window.removeEventListener("keydown", modifiers, true);
      window.removeEventListener("keyup", modifiers, true);
      window.removeEventListener("pointerover", modifiers, true);
      window.removeEventListener("blur", reset);
      reset();
    }
  };
}
