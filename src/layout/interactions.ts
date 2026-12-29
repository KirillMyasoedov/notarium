import { TextGrip } from "./textGrip";
import type { Editor } from "@tiptap/core";
import { PageLayout } from "./pageLayout";
import { PageGesture } from "./gesture";
import { documentScale, PageMeasure } from "./measure";
import { insertAtPoint } from "./commands";
import type { DrawingEdge } from "../core/frameGesture";

export function attachPage(editor: Editor) {
  const root = editor.view.dom;
  const layout = new PageLayout(editor);
  const grip = new TextGrip(root);
  let gesture: PageGesture | undefined;
  let pointer: number | undefined;
  const scroll = root.closest<HTMLElement>(".editor-scroll");
  let frame = 0;
  let latest: PointerEvent | undefined;
  function end(save: boolean) {
    if (!gesture) return;
    cancelAnimationFrame(frame);
    frame = 0;
    latest = undefined;
    const active = gesture;
    gesture = undefined;
    pointer = undefined;
    root.classList.remove("moving-object");
    try {
      active.finish(save);
    } finally {
      layout.resume();
    }
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || gesture || !(e.target instanceof Element)) return;
    const target = e.target;
    const edge = target.closest<HTMLElement>("[data-drawing-edge]")?.dataset
      .drawingEdge as DrawingEdge | undefined;
    const formula = target
      .closest<HTMLElement>(".formula-grip")
      ?.closest<HTMLElement>(".node-mathObject");
    const handle = target.closest(
      ".page-grip,.drawing-caption,.plot-block .block-caption,.continuous-editor > img",
    );
    const element =
      target === grip.handle
        ? grip.block
        : target.closest<HTMLElement>(".continuous-editor > *");
    const textGrip =
      element &&
      target === element &&
      e.clientX < element.getBoundingClientRect().left;
    if (
      (handle || edge || formula || textGrip || e.altKey) &&
      !target.closest("input,textarea,select,button")
    ) {
      const page = new PageMeasure(editor);
      const item = page.items.find((i) => i.element === element);
      if (!item || !("placement" in item.node.attrs)) return;
      e.preventDefault();
      e.stopPropagation();
      const drawing = item.element.querySelector<HTMLElement>(".drawing-block");
      drawing?.focus({ preventScroll: true });
      layout.suspend();
      pointer = e.pointerId;
      root.setPointerCapture(pointer);
      grip.hide();
      if (!edge) root.classList.add("moving-object");
      gesture = new PageGesture(
        page,
        item,
        page.point(e.clientX, e.clientY),
        edge,
        formula ?? undefined,
      );
      gesture.move(page.point(e.clientX, e.clientY));
      return;
    }
    if (
      target.closest(
        ".drawing-block,.plot-block,.object-handle,.inline-object,a,input,button,textarea,select,li,td,th",
      )
    )
      return;
    if (
      !root.classList.contains("spatial-page") &&
      !target.closest(".document-object")
    )
      return;
    if (
      target !== root &&
      !target.matches(".document-object,.react-renderer,p,h1,h2,h3,h4,h5,h6")
    )
      return;
    const page = new PageMeasure(editor);
    const point = page.point(e.clientX, e.clientY);
    const item = page.items.find((i) => i.element === element);
    if (
      item &&
      !item.graphic &&
      item.parts.some(
        (r) =>
          point.y >= r.y - 2 &&
          point.y <= r.y + r.height + 2 &&
          point.x <= r.x + r.width + 8,
      )
    )
      return;
    if (insertAtPoint(page, point)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  function paint() {
    frame = 0;
    const event = latest;
    if (!event || !gesture) return;
    const rect = root.getBoundingClientRect();
    const scale = documentScale(root);
    const view = scroll?.getBoundingClientRect();
    gesture.move({
      x: (event.clientX - rect.left) / scale,
      y: (event.clientY - rect.top) / scale,
    });
    if (!scroll || !view || event.type !== "pointermove") return;
    const direction =
      event.clientY < view.top + 24
        ? -1
        : event.clientY > view.bottom - 24
          ? 1
          : 0;
    if (!direction) return;
    const before = scroll.scrollTop;
    scroll.scrollTop += direction * 10;
    if (before !== scroll.scrollTop) frame = requestAnimationFrame(paint);
  }
  function move(e: PointerEvent) {
    if (!gesture || pointer !== e.pointerId) return;
    latest = e;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    cancelAnimationFrame(frame);
    latest = e;
    paint();
    end(true);
  };
  const cancel = () => end(false);
  const escape = (e: KeyboardEvent) => {
    if (gesture && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }
  };
  grip.handle.addEventListener("pointerdown", down);
  root.addEventListener("pointerdown", down, true);
  root.addEventListener("pointermove", move);
  root.addEventListener("pointerup", up);
  root.addEventListener("lostpointercapture", cancel);
  document.addEventListener("keydown", escape, true);
  return () => {
    cancel();
    layout.destroy();
    grip.handle.removeEventListener("pointerdown", down);
    grip.destroy();
    root.removeEventListener("pointerdown", down, true);
    root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerup", up);
    root.removeEventListener("lostpointercapture", cancel);
    document.removeEventListener("keydown", escape, true);
  };
}
