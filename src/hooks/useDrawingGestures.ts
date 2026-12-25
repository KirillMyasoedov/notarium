import { useRef, useState } from "react";
import type { useDrawingCamera } from "./useDrawingCamera";
import type { DrawingTool as Tool } from "../core/blocks";
import { ShapeGesture } from "../core/shapeGesture";
import { uid, type Shape, type Point, type Block } from "../core/model";
import { resizeShape, type ResizeHandle } from "../core/resizeShape";
import { boxBetween, shapesInMarquee, textBox } from "../core/drawingGeometry";
import { EraserGesture } from "../core/eraserGesture";

export function useDrawingGestures(
  block: Extract<Block, { type: "drawing" }>,
  onChange: (b: Block) => void,
  drawing: React.RefObject<HTMLDivElement | null>,
  camera: ReturnType<typeof useDrawingCamera>,
  textDraft: Shape | null,
  setTextDraft: React.Dispatch<React.SetStateAction<Shape | null>>,
) {
  const { svg, viewBounds, point, setEraserPosition } = camera;
  const [tool, setTool] = useState<Tool>("cursor"),
    [color, setColor] = useState("#000000"),
    [width, setWidth] = useState(2.5),
    [selected, setSelected] = useState<Set<string>>(() => new Set()),
    [draft, setDraft] = useState<Shape | null>(null);
  const [fontSize, setFontSize] = useState(20);
  const [eraserSize, setEraserSize] = useState(14);
  const selectedText = block.shapes.find(
    (s) => selected.size === 1 && selected.has(s.id) && s.kind === "text",
  );
  const saveText = () => {
    if (!textDraft) return;
    setTextDraft(null);
    const original = block.shapes.find((shape) => shape.id === textDraft.id);
    const nonempty = Boolean(textDraft.text?.trim());
    if (!original && !nonempty) return;
    if (JSON.stringify(original) === JSON.stringify(textDraft)) return;
    const shapes = original
      ? nonempty
        ? block.shapes.map((shape) => (shape === original ? textDraft : shape))
        : block.shapes.filter((shape) => shape !== original)
      : [...block.shapes, textDraft];
    onChange({ ...block, shapes });
  };
  const finishSelection = () => {
    saveText();
    setSelected(new Set());
  };
  const editText = (shape: Shape) => {
    setSelected(new Set([shape.id]));
    setTextDraft(
      shape.points.length > 1
        ? shape
        : resizeShape(shape, { x: 0, y: 0 }, { x: 0, y: 0 }),
    );
  };
  const gesture = useRef<ShapeGesture | null>(null);
  const marqueeGesture = useRef<{ start: Point; current: Point } | null>(null);
  const [marquee, setMarquee] = useState<ReturnType<typeof boxBetween> | null>(
    null,
  );
  const [erasedPreview, setErasedPreview] = useState<Shape[] | null>(null);
  const eraseGesture = useRef<{
    pointerId: number;
    stroke: EraserGesture;
  } | null>(null);
  const eraseAt = (event: React.PointerEvent) => {
    const active = eraseGesture.current;
    if (active?.pointerId !== event.pointerId) return;
    const next = point(event);
    if (next && active.stroke.advance(next))
      setErasedPreview(active.stroke.shapes);
  };
  const cancelGesture = () => {
    eraseGesture.current = null;
    gesture.current = null;
    marqueeGesture.current = null;
    setMarquee(null);
    setErasedPreview(null);
    setDraft(null);
  };
  const showEraser = (event: React.PointerEvent) => {
    if (tool !== "eraser" || event.pointerType === "touch") return;
    const position = point(event);
    const view = svg.current?.viewBox.baseVal;
    setEraserPosition(
      position &&
        view &&
        position.x >= view.x &&
        position.y >= view.y &&
        position.x <= view.x + view.width &&
        position.y <= view.y + view.height
        ? position
        : null,
    );
  };
  const begin = (e: React.PointerEvent, shape?: Shape) => {
    if (e.button !== 0) return;
    if (textDraft) {
      e.preventDefault();
      e.stopPropagation();
      finishSelection();
      drawing.current?.focus({ preventScroll: true });
      return;
    }
    if (tool === "eraser") {
      setSelected(new Set());
      const start = point(e);
      if (eraseGesture.current || !start) return;
      e.preventDefault();
      e.stopPropagation();
      drawing.current?.focus({ preventScroll: true });
      svg.current!.setPointerCapture(e.pointerId);
      eraseGesture.current = {
        pointerId: e.pointerId,
        stroke: new EraserGesture(block.shapes, eraserSize),
      };
      eraseAt(e);
      return;
    }
    if (
      shape &&
      tool !== "cursor" &&
      (tool === "select" || !selected.has(shape.id))
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    const p = point(e);
    if (!p) return;
    drawing.current?.focus({ preventScroll: true });
    if (shape && (tool === "cursor" || selected.has(shape.id))) {
      const group = selected.has(shape.id) ? selected : new Set([shape.id]);
      setSelected(group);

      gesture.current = new ShapeGesture(shape, p, { kind: "move", group });
      return;
    }
    setSelected(new Set());
    if (tool === "cursor") return;
    svg.current!.setPointerCapture(e.pointerId);
    if (tool === "select") {
      marqueeGesture.current = { start: p, current: p };
      return;
    }
    const s: Shape = { id: uid(), kind: tool, points: [p, p], color, width };

    gesture.current = new ShapeGesture(s, p, {
      kind: "create",
      deselecting: selected.size > 0,
    });
    setDraft(s);
  };
  const beginResize = (
    event: React.PointerEvent,
    shape: Shape,
    resize: ResizeHandle,
  ) => {
    if (event.button !== 0 || !svg.current) return;
    const start = point(event);
    if (!start) return;
    event.preventDefault();
    const textEditing = textDraft?.id === shape.id;
    if (!textEditing) drawing.current?.focus({ preventScroll: true });
    svg.current.setPointerCapture(event.pointerId);

    gesture.current = new ShapeGesture(shape, start, {
      kind: "resize",
      handle: resize,
      textEditing,
    });
  };
  const move = (e: React.PointerEvent) => {
    if (tool === "eraser") {
      showEraser(e);
      eraseAt(e);
      return;
    }
    const selection = marqueeGesture.current;
    if (selection) {
      const p = point(e);
      if (p) {
        selection.current = p;
        setMarquee(boxBetween(selection.start, p));
      }
      return;
    }
    const g = gesture.current;
    if (!g) return;
    const p = point(e);
    if (!p) return;

    if (!g.advance(p)) return;
    if (!svg.current!.hasPointerCapture(e.pointerId)) {
      svg.current!.setPointerCapture(e.pointerId);
    }

    if (g.editingText) setTextDraft(g.current);
    else setDraft(g.current);
  };
  const end = (event: React.PointerEvent) => {
    const active = eraseGesture.current;
    if (active) {
      if (active.pointerId !== event.pointerId) return;
      eraseAt(event);
      cancelGesture();
      if (active.stroke.shapes !== block.shapes) {
        onChange({ ...block, shapes: active.stroke.shapes });
        setSelected(new Set());
      }
      return;
    }
    const selection = marqueeGesture.current;
    if (selection) {
      const area = boxBetween(
        selection.start,
        point(event) ?? selection.current,
      );
      marqueeGesture.current = null;
      setMarquee(null);
      if (area.width < 2 && area.height < 2) return;
      setSelected(shapesInMarquee(block.shapes, area, viewBounds));
      return;
    }
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    setDraft(null);
    if (g.mode.kind !== "create") {
      if (g.current === g.shape || g.editingText) return;
      onChange({
        ...block,
        shapes: block.shapes.map((shape) => g.apply(shape)),
      });
      return;
    }
    if (g.isDeselectClick) return;
    if (g.shape.kind === "text") {
      const box = textBox(g.current);
      if (box.width >= 12 && box.height >= 8)
        editText({ ...g.current, fontSize, text: "" });
      return;
    }
    onChange({ ...block, shapes: [...block.shapes, g.current] });
    setSelected(new Set([g.current.id]));
  };

  const currentGesture = gesture.current;
  const newShape = currentGesture?.mode.kind === "create" ? draft : null;
  const visibleShapes = (erasedPreview ?? block.shapes)
    .filter((shape) => shape.id !== textDraft?.id)
    .map((shape) =>
      draft && currentGesture && currentGesture.mode.kind !== "create"
        ? currentGesture.apply(shape)
        : shape,
    );
  const selectionShapes = textDraft
    ? [textDraft]
    : visibleShapes.filter((shape) => selected.has(shape.id));
  const canDelete = block.shapes.some((shape) => selected.has(shape.id));
  const deleteSelection = () => {
    if (!canDelete) return;
    cancelGesture();
    onChange({
      ...block,
      shapes: block.shapes.filter((shape) => !selected.has(shape.id)),
    });
    setTextDraft(null);
    setSelected(new Set());
    drawing.current?.focus({ preventScroll: true });
  };

  const toolbar = {
    tool,
    color,
    width,
    eraserSize,
    showFont: tool === "text" || (tool === "cursor" && !!selectedText),
    fontSize:
      textDraft?.fontSize ??
      (selectedText ? (selectedText.fontSize ?? 20) : fontSize),
    onTool: (t: Tool) => {
      if (textDraft || (t !== "cursor" && t !== "select")) finishSelection();
      setTool(t);
    },
    onColor: (c: string) => {
      setColor(c);
      setTextDraft((d) => d && { ...d, color: c });
    },
    onSize: tool === "eraser" ? setEraserSize : setWidth,
    onFontSize: (size: number) => {
      setFontSize(size);
      if (textDraft) setTextDraft({ ...textDraft, fontSize: size });
      else if (selectedText) {
        onChange({
          ...block,
          shapes: block.shapes.map((s) =>
            s.id === selectedText.id ? { ...s, fontSize: size } : s,
          ),
        });
        drawing.current?.focus({ preventScroll: true });
      }
    },
  };
  return {
    toolbar,
    canDelete,
    deleteSelection,
    finishSelection,
    cancelGesture,
    hasSelection: () =>
      !!(
        selected.size ||
        marqueeGesture.current ||
        gesture.current ||
        eraseGesture.current
      ),
    surfaceEvents: {
      begin,
      move,
      end,
      showEraser,
      cancelGesture,
      visibleShapes,
      selected,
      editText,
      newShape,
      marquee,
      selectionShapes,
      beginResize,
    },
  };
}
